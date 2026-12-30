package service

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/service/fsrs"
	"go.uber.org/zap"
)

type LearningService struct {
	repo		*repository.DictionaryRepository
	outboxService *OutboxService
	fsrsEngine    *fsrs.Engine
	db		*pgxpool.Pool
	redis		*redis.Client
	aiService     *AIService
	logger		*zap.Logger
}

func NewLearningService(repo *repository.DictionaryRepository, outbox *OutboxService, engine *fsrs.Engine, db *pgxpool.Pool, rdb *redis.Client, aiService *AIService, logger *zap.Logger) *LearningService {
	return &LearningService{
		repo:		repo,
		outboxService:	outbox,
		fsrsEngine:	engine,
		db:		db,
		redis:		rdb,
		aiService:	aiService,
		logger:		logger,
	}
}

const (
	SessionLimit       = 50
	DefaultMaxNewWords = 15 // 15 words = 30 cards (Recognition + Production)
)

// ComputeTargetNewCards calculates how many new cards to include in a daily session
// based on due review count, session ceiling, and maximum new words quota.
func ComputeTargetNewCards(reviewCount, sessionLimit, maxNewWords int) int {
	remainingSlots := sessionLimit - reviewCount
	if remainingSlots < 0 {
		remainingSlots = 0
	}
	maxNewAllowed := maxNewWords * 2
	if remainingSlots > maxNewAllowed {
		return maxNewAllowed
	}
	return remainingSlots
}

// SplitNewCardQuota returns how many of the targetNew new cards may be recognition (non-production)
// cards. It is capped at maxNewWords so a new word's production card cannot double the number of
// new words introduced per day; unlocked production cards fill whatever budget remains.
func SplitNewCardQuota(targetNew, maxNewWords int) int {
	if targetNew <= 0 {
		return 0
	}
	if targetNew > maxNewWords {
		return maxNewWords
	}
	return targetNew
}

// productionGateEnabled reports whether production cards are held back until their recognition
// sibling has graduated. Set SRS_GATE_PRODUCTION_CARDS=false to restore the legacy selection
// without a deploy of data or schema changes (Spec 57 R3).
func productionGateEnabled() bool {
	return os.Getenv("SRS_GATE_PRODUCTION_CARDS") != "false"
}

func (s *LearningService) GetDailyCards(ctx context.Context, userID uuid.UUID, loc *time.Location) (*dto.DailySessionDto, error) {
	return s.GetDailyCardsWithFilter(ctx, userID, loc, dto.SessionFilter{})
}

func (s *LearningService) GetDailyCardsWithFilter(ctx context.Context, userID uuid.UUID, loc *time.Location, filter dto.SessionFilter) (*dto.DailySessionDto, error) {
	if loc == nil {
		loc = time.UTC
	}
	plan, err := s.repo.Plan(ctx, userID, time.Now().In(loc), filter.Normalize())
	if err != nil {
		return nil, err
	}
	totalCount, err := s.repo.CountTotalWords(ctx, userID)
	if err != nil {
		return nil, err
	}
	finalBatch, err := s.repo.PlannedCards(ctx, userID, plan.IDs)
	if err != nil {
		return nil, err
	}

	cards := make([]dto.DictionaryItemDto, 0, len(finalBatch))
	for _, dw := range finalBatch {
		cards = append(cards, s.mapCardToDto(&dw))
	}

	result := &dto.DailySessionDto{
		ReviewTiming:        plan.ReviewTiming,
		Cards:			cards,
		TotalDictionarySize:	totalCount,
		RemainingToday:      plan.Remaining,
		ForgottenWords:      plan.Forgotten,
	}

	return result, nil
}

// LocalReviewTimestamp projects a UTC instant into a time.Time whose UTC calendar
// components (Year, Month, Day) match the user's wall-clock date in loc. This ensures
// PostgreSQL DATE columns (last_reviewed, next_repetition_date) and FSRS startOfDayUTC
// align with the user's local day even when reviewing between 00:00 and 03:00 local time.
func LocalReviewTimestamp(nowUTC time.Time, loc *time.Location) time.Time {
	if loc == nil {
		loc = time.UTC
	}
	inLoc := nowUTC.In(loc)
	return time.Date(inLoc.Year(), inLoc.Month(), inLoc.Day(), inLoc.Hour(), inLoc.Minute(), inLoc.Second(), inLoc.Nanosecond(), time.UTC)
}

// ReviewCardWithUserAndLocation accepts a scheduled review from a legacy client.
func (s *LearningService) ReviewCardWithUserAndLocation(ctx context.Context, userID uuid.UUID, cardID int64, rating string, responseTimeMs int, loc *time.Location) (*dto.ReviewResponseDto, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer s.rollbackReview(ctx, tx)
	card, err := repository.FindReviewCard(ctx, tx, userID, cardID)
	// The legacy endpoint distinguishes a missing card from another owner's.
	if errors.Is(err, pgx.ErrNoRows) {
		var exists bool
		if lookupErr := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM dictionary WHERE id=$1)", cardID).Scan(&exists); lookupErr != nil {
			return nil, lookupErr
		}
		if exists {
			return nil, repository.ErrCardForbidden
		}
	}
	if err != nil {
		return nil, err
	}
	return s.applyReview(ctx, tx, card, rating, responseTimeMs, loc, nil)
}

// SyncReview returns the original receipt even when a later review has advanced the card.
func (s *LearningService) SyncReview(ctx context.Context, user uuid.UUID, id int64, req dto.SyncReviewRequest, loc *time.Location) (*dto.ReviewReceipt, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer s.rollbackReview(ctx, tx)
	card, err := repository.FindReviewCard(ctx, tx, user, id)
	if err != nil {
		return nil, err
	}
	receipt, err := repository.ReviewReceiptFor(ctx, tx, user, id, req)
	if err != nil || receipt != nil {
		return receipt, err
	}
	if card.TotalReviews != *req.ExpectedReviews {
		return nil, repository.ErrReviewConflict
	}
	result, err := s.applyReview(ctx, tx, card, req.Rating, req.ResponseTimeMs, loc, &req)
	if err != nil {
		return nil, err
	}
	return &dto.ReviewReceipt{ReviewID: req.ReviewID, TotalReviews: card.TotalReviews, RepeatInSession: result.RepeatInSession, LearningDue: card.LearningDue}, nil
}

func (s *LearningService) rollbackReview(ctx context.Context, tx pgx.Tx) {
	if err := tx.Rollback(ctx); err != nil && !errors.Is(err, pgx.ErrTxClosed) && s.logger != nil {
		s.logger.Warn("Failed to roll back review", zap.Error(err))
	}
}

func (s *LearningService) applyReview(ctx context.Context, tx pgx.Tx, card *model.Dictionary, rating string, responseTimeMs int, loc *time.Location, req *dto.SyncReviewRequest) (*dto.ReviewResponseDto, error) {
	stabilityBefore := card.Stability
	difficultyBefore := 11 - 4*card.EaseFactor
	stateBefore := card.Status
	stateBeforeWasLeech := card.IsLeech
	totalReviewsBefore := card.TotalReviews

	now := time.Now().UTC().Truncate(time.Microsecond)
	reviewNow := LocalReviewTimestamp(now, loc)
	day := time.Date(reviewNow.Year(), reviewNow.Month(), reviewNow.Day(), 0, 0, 0, 0, time.UTC)
	if err := repository.CheckReview(ctx, tx, card.UserID, card.ID, day); err != nil {
		return nil, err
	}
	var elapsedDays float32
	if card.LastReviewed != nil {
		elapsedDays = float32(day.Sub(*card.LastReviewed).Hours() / 24)
	}
	state := cardStateFromDictionary(card)
	var prediction *float64
	var checkpoint *int
	scale := 1.0
	if stateBefore == "review" && elapsedDays >= 1 && state.Interval > 0 {
		r := s.fsrsEngine.CalculateRetrievability(&state, day)
		prediction = &r
		if card.FirstSuccess != nil {
			age := int(day.Sub(*card.FirstSuccess).Hours() / 24)
			if age == 7 || age == 30 {
				checkpoint = &age
			}
		}
		if rating == "remember" {
			var err error
			scale, err = calibration(ctx, tx, card.UserID, card.CardType)
			if err != nil {
				return nil, err
			}
		}
	}
	result := s.fsrsEngine.ReviewAt(&state, fsrs.UserRating(rating), responseTimeMs, nil, reviewNow)
	if state.Status == "review" && card.RepetitionLevel == 0 && card.FirstSuccess == nil {
		card.FirstSuccess = &day
	}
	fsrs.Schedule(&state, &result, day, card.FirstSuccess, scale)

	applyCardStateToDictionary(&state, card)
	if card.LearningDue != nil {
		// The engine counts in the user's wall clock, which only dates need.
		// This is a moment and is compared with NOW(), so it goes back to UTC.
		due := now.Add(card.LearningDue.Sub(reviewNow))
		card.LearningDue = &due
	}

	s.logger.Info("Card processed by FSRS Engine",
		zap.Int64("cardId", card.ID),
		zap.String("stateBefore", stateBefore),
		zap.String("statusAfter", card.Status),
		zap.String("rating", rating),
		zap.Float32("stabilityBefore", stabilityBefore),
		zap.Float32("stabilityAfter", card.Interval),
		zap.Int("nextIntervalDays", result.NextIntervalDays),
		zap.Bool("repeatInSession", result.RepeatInSession),
		zap.Any("nextRepDate", card.NextRepetitionDate),
		zap.Any("learningDue", card.LearningDue),
		zap.Int("learningStep", card.LearningStep))

	ratingInt := 3
	if rating == "forgot" {
		ratingInt = 1
	}

	reviewLog := &model.ReviewLog{
		Direction: card.CardType, StudyDay: day, PredictedRecall: prediction, IntervalScale: scale, Checkpoint: checkpoint,
		UserID:			card.UserID,
		CardID:			card.ID,
		ReviewedAt:		now,
		Rating:			ratingInt,
		ResponseTimeMs:		responseTimeMs,
		StabilityBefore:	stabilityBefore,
		DifficultyBefore:	difficultyBefore,
		ElapsedDays:		elapsedDays,
		ScheduledDays:		float32(result.NextIntervalDays),
		State:			stateBefore,
	}

	if err := s.repo.SaveReviewLog(ctx, tx, reviewLog); err != nil {
		s.logger.Error("Failed to save review log", zap.Error(err), zap.Int64("cardId", card.ID))
		return nil, err
	}

	event := dto.WordReviewedEvent{
		UserID:		card.UserID,
		CardID:		card.ID,
		Rating:		rating,
		ReviewedAt:	now,
	}
	if err := s.outboxService.SaveEvent(ctx, tx, card.UserID.String(), "WORD_REVIEWED", event, "word-reviewed-events"); err != nil {
		return nil, err
	}

	if err := s.repo.SaveTxOptimistic(ctx, tx, card, totalReviewsBefore); err != nil {
		s.logger.Error("Failed to save reviewed card", zap.Error(err), zap.Int64("cardId", card.ID))
		return nil, err
	}

	if req != nil {
		if err := repository.SaveReviewReceipt(ctx, tx, card.UserID, card.ID, *req, result.RepeatInSession, card.LearningDue); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	ReviewsTotal.WithLabelValues(rating, card.Status).Inc()
	s.InvalidateCache(ctx, card.UserID)

	response := &dto.ReviewResponseDto{
		LearningDue:      card.LearningDue,
		Card:			s.mapCardToDto(card),
		RepeatInSession:	result.RepeatInSession,
		NextIntervalDays:	result.NextIntervalDays,
		Stability:		card.Stability,
		Retrievability:		card.Retrievability,
		RollingRetention:	card.RollingRetention,
		IsLeech:		card.IsLeech,
		CardType:		card.CardType,
	}

	if card.IsLeech && !stateBeforeWasLeech {
		s.publishLeechEvent(ctx, card)
	}

	return response, nil
}

func (s *LearningService) publishLeechEvent(ctx context.Context, card *model.Dictionary) {
	event := dto.LeechDetectedEvent{
		UserID:		card.UserID,
		CardID:		card.ID,
		Word:		card.Word,
		Context:	card.Context,
		DetectedAt:	time.Now(),
	}
	s.logger.Warn("Leech detected", zap.Int64("cardId", card.ID), zap.String("word", card.Word), zap.Any("event", event))
}

func (s *LearningService) RefreshSession(ctx context.Context, userID uuid.UUID) error {
	if s.redis != nil {
		iter := s.redis.Scan(ctx, 0, fmt.Sprintf("srs:stats:%s*", userID.String()), 0).Iterator()
		for iter.Next(ctx) {
			s.redis.Del(ctx, iter.Val())
		}
		s.redis.Del(ctx, "srs:stats:"+userID.String())
	}
	if s.logger != nil {
		s.logger.Info("SRS Session Refresh requested (no-op with direct DB queries)", zap.String("userId", userID.String()))
	}
	return nil
}

func (s *LearningService) InvalidateCache(ctx context.Context, userID uuid.UUID) {
	_ = s.RefreshSession(ctx, userID)
}

func (s *LearningService) GetRetentionStats(ctx context.Context, userID uuid.UUID) (float32, error) {
	thirtyDaysAgo := time.Now().AddDate(0, 0, -30)

	query := `
		SELECT 
			COUNT(*) as total,
			COUNT(*) FILTER (WHERE rating >= 3) as success
		FROM review_log 
		WHERE user_id = $1 AND reviewed_at >= $2 AND predicted_recall IS NOT NULL`

	var total, success int
	err := s.db.QueryRow(ctx, query, userID, thirtyDaysAgo).Scan(&total, &success)
	if err != nil {
		return 0, err
	}

	if total == 0 {
		return 0, nil
	}

	return float32(success) / float32(total), nil
}

func (s *LearningService) GetCohortRetentionStats(ctx context.Context, userID uuid.UUID) (map[string]float32, error) {
	query := `
		SELECT 
			CASE 
				WHEN total_reviews <= 5 THEN 'newbie'
				WHEN total_reviews <= 20 THEN 'stranger'
				WHEN total_reviews <= 50 THEN 'acquaintance'
				ELSE 'friend'
			END as cohort,
			AVG(rolling_retention) as avg_retention
		FROM dictionary 
		WHERE user_id = $1 AND total_reviews > 0
		GROUP BY cohort`

	rows, err := s.db.Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	stats := make(map[string]float32)
	for rows.Next() {
		var cohort string
		var avg float32
		if err := rows.Scan(&cohort, &avg); err != nil {
			return nil, err
		}
		stats[cohort] = avg
	}
	return stats, nil
}

func cardStateFromDictionary(d *model.Dictionary) fsrs.CardState {
	return fsrs.CardState{
		Status:			d.Status,
		EaseFactor:		d.EaseFactor,
		Interval:		d.Interval,
		Stability:		d.Stability,
		Retrievability:		d.Retrievability,
		RepetitionLevel:	d.RepetitionLevel,
		LearningStep:		d.LearningStep,
		LearningDue:		d.LearningDue,
		NextRepetitionDate:	d.NextRepetitionDate,
		LastReviewed:		d.LastReviewed,
		TotalReviews:		d.TotalReviews,
		CorrectReviews:		d.CorrectReviews,
		ConsecutiveSuccess:	d.ConsecutiveSuccess,
		Lapses:			d.Lapses,
		HardCount:		d.HardCount,
		RollingRetention:	d.RollingRetention,
		DifficultyScore:	d.DifficultyScore,
		IsLeech:		d.IsLeech,
	}
}

func applyCardStateToDictionary(state *fsrs.CardState, d *model.Dictionary) {
	d.Status = state.Status
	d.EaseFactor = state.EaseFactor
	d.Interval = state.Interval
	d.Stability = state.Stability
	d.Retrievability = state.Retrievability
	d.RepetitionLevel = state.RepetitionLevel
	d.LearningStep = state.LearningStep
	d.LearningDue = state.LearningDue
	d.NextRepetitionDate = state.NextRepetitionDate
	d.LastReviewed = state.LastReviewed
	d.TotalReviews = state.TotalReviews
	d.CorrectReviews = state.CorrectReviews
	d.ConsecutiveSuccess = state.ConsecutiveSuccess
	d.Lapses = state.Lapses
	d.HardCount = state.HardCount
	d.RollingRetention = state.RollingRetention
	d.DifficultyScore = state.DifficultyScore
	d.IsLeech = state.IsLeech
}

func (s *LearningService) mapCardToDto(dw *model.Dictionary) dto.DictionaryItemDto {
	return dto.DictionaryItemDto{
		TotalReviews:       dw.TotalReviews,
		ID:                 dw.ID,
		UserID:             dw.UserID,
		HighlightedText:    dw.Word,
		TranslatedText:     dw.Translation,
		Transcription:      dw.Transcription,
		Context:            dw.Context,
		ResourceName:       dw.Source,
		Status:             dw.Status,
		NextRepetitionDate: dw.NextRepetitionDate,
		DifficultyScore:    dw.DifficultyScore,
		Definition:         dw.Definition,
		ImageUrl:           dw.ImageUrl,
		IsLeech:            dw.IsLeech,
		Stability:          dw.Stability,
		Retrievability:     dw.Retrievability,
		RollingRetention:   dw.RollingRetention,
		CardType:           dw.CardType,
		Note:               dw.Note,
		TimestampSec:       dw.TimestampSec,
		SourceUrl:          dw.SourceUrl,
	}
}

func interleaveCards(cards []model.Dictionary) []model.Dictionary {
	if len(cards) <= 2 {
		return cards
	}

	rand.Shuffle(len(cards), func(i, j int) { cards[i], cards[j] = cards[j], cards[i] })

	for i := 0; i < len(cards)-1; i++ {
		if cards[i].Word == cards[i+1].Word {

			swapped := false
			for j := i + 2; j < len(cards); j++ {

				if cards[j].Word != cards[i].Word {
					cards[i+1], cards[j] = cards[j], cards[i+1]
					swapped = true
					break
				}
			}
			if !swapped {

				for j := 0; j < i; j++ {
					if cards[j].Word != cards[i+1].Word &&
						(j == 0 || cards[j-1].Word != cards[i+1].Word) &&
						cards[j+1].Word != cards[i+1].Word {
						cards[i+1], cards[j] = cards[j], cards[i+1]
						break
					}
				}
			}
		}
	}
	return cards
}

// ReviewRepeat returns the current card for a pending in-session repeat.
func (s *LearningService) ReviewRepeat(ctx context.Context, user uuid.UUID, id int64, reviewID uuid.UUID) (*dto.DictionaryItemDto, error) {
	card, err := s.repo.FindReviewRepeat(ctx, user, id, reviewID)
	if err != nil {
		return nil, err
	}
	item := s.mapCardToDto(card)
	return &item, nil
}

func calibration(ctx context.Context, tx pgx.Tx, user uuid.UUID, direction int) (float64, error) {
	rows, err := tx.Query(ctx, `SELECT predicted_recall,rating=3 FROM review_log
 WHERE user_id=$1 AND direction=$2 AND predicted_recall IS NOT NULL
 ORDER BY reviewed_at DESC,id DESC LIMIT 200`, user, direction)
	if err != nil {
		return 1, err
	}
	defer rows.Close()
	history := make([]fsrs.Observation, 0, 200)
	for rows.Next() {
		var sample fsrs.Observation
		if err := rows.Scan(&sample.Predicted, &sample.Remembered); err != nil {
			return 1, err
		}
		history = append(history, sample)
	}
	return fsrs.Calibrate(history), rows.Err()
}
