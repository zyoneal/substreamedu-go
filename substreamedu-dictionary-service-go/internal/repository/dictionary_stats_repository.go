package repository

import (
	"context"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

func ComputeGatedSessionNewCards(sessionDueCards, newRecognitionCards, unlockedProductionCards int64, gateEnabled bool) (int64, int64) {
	const sessionLimit int64 = 50
	const maxNewWords int64 = 15
	const maxNewCards int64 = maxNewWords * 2

	targetNew := sessionLimit - sessionDueCards
	if targetNew <= 0 {
		return 0, 0
	}
	if targetNew > maxNewCards {
		targetNew = maxNewCards
	}

	if !gateEnabled {
		totalNew := newRecognitionCards + unlockedProductionCards
		if targetNew > totalNew {
			targetNew = totalNew
		}
		return targetNew, (targetNew + 1) / 2
	}

	recCap := targetNew
	if recCap > maxNewWords {
		recCap = maxNewWords
	}
	selectedRec := newRecognitionCards
	if selectedRec > recCap {
		selectedRec = recCap
	}

	remaining := targetNew - selectedRec
	selectedProd := unlockedProductionCards
	if selectedProd > remaining {
		selectedProd = remaining
	}

	sessionNewCards := selectedRec + selectedProd
	sessionNewWords := selectedRec
	if sessionNewWords == 0 && selectedProd > 0 {
		sessionNewWords = selectedProd
	}
	return sessionNewCards, sessionNewWords
}

func (r *DictionaryRepository) SaveReviewLog(ctx context.Context, tx DB, l *model.ReviewLog) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO review_log (user_id, card_id, reviewed_at, rating, response_time_ms, 
		                       stability_before, difficulty_before, elapsed_days, scheduled_days, state)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		l.UserID, l.CardID, l.ReviewedAt, l.Rating, l.ResponseTimeMs,
		l.StabilityBefore, l.DifficultyBefore, l.ElapsedDays, l.ScheduledDays, l.State)
	return err
}

func (r *DictionaryRepository) GetUserReviewDates(ctx context.Context, userID uuid.UUID, tz string) ([]time.Time, error) {
	if tz == "" {
		tz = "UTC"
	}
	rows, err := r.db.Query(ctx, `
		SELECT DISTINCT CAST(((reviewed_at AT TIME ZONE 'UTC') AT TIME ZONE $2) AS DATE) as review_date
		FROM review_log
		WHERE user_id = $1
		ORDER BY review_date DESC`, userID, tz)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var dates []time.Time
	for rows.Next() {
		var d time.Time
		if err := rows.Scan(&d); err != nil {
			return nil, err
		}
		dates = append(dates, d)
	}
	return dates, nil
}

// masteredRepetitions is how many repetitions make a word learned: on the dashboard, in learning groups
// and on the dictionary page (MASTERED_STEPS in DictionaryPage/city/plan.ts). All must show the same counts.
const masteredRepetitions = 5

// GetDictionaryStats counts every word once: the words that are neither new nor learning are mastered.
func (r *DictionaryRepository) GetDictionaryStats(ctx context.Context, userID uuid.UUID, dueCutoff time.Time) (*dto.DictionaryStatsDto, error) {
	todayStart := time.Date(dueCutoff.Year(), dueCutoff.Month(), dueCutoff.Day(), 0, 0, 0, 0, dueCutoff.Location())
	var stats dto.DictionaryStatsDto
	var totalNewCards int64
	var newRecognitionCards int64
	var unlockedProductionCards int64
	err := r.db.QueryRow(ctx, `
		SELECT 
			COUNT(*) FILTER (WHERE card_type = 0) as total,
			COUNT(*) FILTER (WHERE COALESCE(status, 'new') = 'new' AND card_type = 0) as new_words,
			COUNT(*) FILTER (WHERE status = 'new') as total_new_cards,
			COUNT(*) FILTER (WHERE status = 'new' AND card_type <> 1) as new_recognition_cards,
			COUNT(*) FILTER (WHERE status = 'new' AND card_type = 1 AND NOT EXISTS (
				SELECT 1 FROM dictionary s
				WHERE s.user_id = dictionary.user_id
				  AND LOWER(s.highlighted_text) = LOWER(dictionary.highlighted_text)
				  AND s.card_type = 0
				  AND (
				      s.status <> 'review'
				      OR s.last_reviewed >= $3
				      OR s.next_repetition_date IS NULL
				      OR s.next_repetition_date <= $2
				  )
			)) as unlocked_production_cards,
			COUNT(*) FILTER (WHERE status NOT IN ('new', 'mastered') AND COALESCE(repetition_level, 0) < $4 AND card_type = 0) as learning,
			COUNT(*) FILTER (WHERE status != 'new' AND (last_reviewed IS NULL OR last_reviewed < $3) AND (
				(status = 'review' AND next_repetition_date <= $2)
				OR
				(status = 'learning' AND learning_due IS NOT NULL AND learning_due <= NOW())
				OR
				(status = 'review' AND next_repetition_date IS NULL)
			)) as due
		FROM dictionary 
		WHERE user_id = $1`, userID, dueCutoff, todayStart, masteredRepetitions).Scan(
		&stats.TotalWords,
		&stats.NewWords,
		&totalNewCards,
		&newRecognitionCards,
		&unlockedProductionCards,
		&stats.LearningWords,
		&stats.DueToday,
	)
	if err != nil {
		return nil, err
	}

	const sessionLimit int64 = 50
	stats.SessionDueCards = stats.DueToday
	if stats.SessionDueCards > sessionLimit {
		stats.SessionDueCards = sessionLimit
	}

	gateEnabled := os.Getenv("SRS_GATE_PRODUCTION_CARDS") != "false"
	if gateEnabled {
		stats.SessionNewCards, stats.SessionNewWords = ComputeGatedSessionNewCards(
			stats.SessionDueCards,
			newRecognitionCards,
			unlockedProductionCards,
			true,
		)
	} else {
		stats.SessionNewCards, stats.SessionNewWords = ComputeGatedSessionNewCards(
			stats.SessionDueCards,
			totalNewCards,
			0,
			false,
		)
	}
	stats.SessionCards = stats.SessionDueCards + stats.SessionNewCards

	return &stats, nil
}

// BucketUpcomingDueDates builds a 7-day FSRS due forecast slice in dueCutoff's location.
// Index 0 holds dueToday; indices 1..6 count scheduled review timestamps for +1..+6 calendar days.
func BucketUpcomingDueDates(dueDates []time.Time, dueCutoff time.Time, dueToday int64) []int64 {
	forecast := make([]int64, 7)
	if dueToday > 0 {
		forecast[0] = dueToday
	}

	loc := dueCutoff.Location()
	if loc == nil {
		loc = time.UTC
	}
	todayUTC := time.Date(dueCutoff.Year(), dueCutoff.Month(), dueCutoff.Day(), 0, 0, 0, 0, time.UTC)

	for _, dt := range dueDates {
		localDt := dt.In(loc)
		dayUTC := time.Date(localDt.Year(), localDt.Month(), localDt.Day(), 0, 0, 0, 0, time.UTC)
		offset := int(dayUTC.Sub(todayUTC) / (24 * time.Hour))
		if offset >= 1 && offset <= 6 {
			forecast[offset]++
		}
	}

	return forecast
}

func (r *DictionaryRepository) GetUpcomingDueForecast(ctx context.Context, userID uuid.UUID, dueCutoff time.Time, dueToday int64) ([]int64, error) {
	windowEnd := dueCutoff.AddDate(0, 0, 6)
	rows, err := r.db.Query(ctx, `
		SELECT next_repetition_date
		FROM dictionary
		WHERE user_id = $1
		  AND status = 'review'
		  AND next_repetition_date IS NOT NULL
		  AND next_repetition_date > $2
		  AND next_repetition_date <= $3`,
		userID, dueCutoff, windowEnd)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var dueDates []time.Time
	for rows.Next() {
		var dt time.Time
		if err := rows.Scan(&dt); err != nil {
			return nil, err
		}
		dueDates = append(dueDates, dt)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	return BucketUpcomingDueDates(dueDates, dueCutoff, dueToday), nil
}

func (r *DictionaryRepository) GetTopUsersByWordCount(ctx context.Context, limit int) ([]dto.TopUserDto, error) {
	rows, err := r.db.Query(ctx, `
		SELECT user_id, COUNT(*) as word_count 
		FROM dictionary 
		WHERE card_type = 0
		GROUP BY user_id 
		ORDER BY word_count DESC 
		LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []dto.TopUserDto
	for rows.Next() {
		var u dto.TopUserDto
		if err := rows.Scan(&u.UserID, &u.WordCount); err != nil {
			return nil, err
		}
		result = append(result, u)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}

func (r *DictionaryRepository) ResetAllSRSProgress(ctx context.Context, userID uuid.UUID) (int64, error) {
	result, err := r.db.Exec(ctx, `
		UPDATE dictionary SET
			status = 'new',
			ease_factor = 2.5,
			interval = 0,
			repetition_level = 0,
			last_reviewed = NULL,
			next_repetition_date = NULL,
			difficulty_score = 0,
			lapses = 0,
			consecutive_success = 0,
			total_reviews = 0,
			correct_reviews = 0,
			hard_count = 0,
			learning_step = 0,
			learning_due = NULL,
			is_leech = false,
			stability = 0,
			retrievability = 0,
			rolling_retention = 0
		WHERE user_id = $1`, userID)
	if err != nil {
		return 0, err
	}
	return result.RowsAffected(), nil
}

func (r *DictionaryRepository) ResetAllSRSProgressGlobal(ctx context.Context) (int64, error) {
	result, err := r.db.Exec(ctx, `
		UPDATE dictionary SET
			status = 'new',
			ease_factor = 2.5,
			interval = 0,
			repetition_level = 0,
			last_reviewed = NULL,
			next_repetition_date = NULL,
			difficulty_score = 0,
			lapses = 0,
			consecutive_success = 0,
			total_reviews = 0,
			correct_reviews = 0,
			hard_count = 0,
			learning_step = 0,
			learning_due = NULL,
			is_leech = false,
			stability = 0,
			retrievability = 0,
			rolling_retention = 0`)
	if err != nil {
		return 0, err
	}
	return result.RowsAffected(), nil
}
