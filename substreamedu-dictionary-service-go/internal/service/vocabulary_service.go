package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/redis/go-redis/v9"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/repository"
	"go.uber.org/zap"
)

var ErrExportLimitExceeded = errors.New("export limit exceeded: maximum allowed cards is 2,500")

type VocabularyService struct {
	repo             *repository.DictionaryRepository
	learningService  *LearningService
	redis            *redis.Client
	aiService        *AIService
	logger           *zap.Logger
	imageDownloadSem chan struct{}
}

func NewVocabularyService(repo *repository.DictionaryRepository, ls *LearningService, rdb *redis.Client, aiService *AIService, logger *zap.Logger) *VocabularyService {
	logger.Info("VocabularyService V11 (Reversed Cards Deep Fix) Initialized")
	return &VocabularyService{
		repo:             repo,
		learningService:  ls,
		redis:            rdb,
		aiService:        aiService,
		logger:           logger,
		imageDownloadSem: make(chan struct{}, 5),
	}
}

func sanitizeTimestampSec(ts *int) *int {
	if ts == nil || *ts < 0 {
		return nil
	}
	v := *ts
	return &v
}

func sanitizeSourceURL(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if strings.HasPrefix(trimmed, "http://") || strings.HasPrefix(trimmed, "https://") {
		return trimmed
	}
	return ""
}

func (s *VocabularyService) AddWord(ctx context.Context, userID uuid.UUID, req dto.AddWordRequestDto) (*dto.DictionaryItemDto, error) {
	timestampSec := sanitizeTimestampSec(req.TimestampSec)
	sourceURL := sanitizeSourceURL(req.SourceUrl)
	var imageURL string
	if req.ImageURL != nil {
		imageURL = *req.ImageURL
	}

	// 1. Check deduplication for recognition card in the same resource
	existingRecognition, err := s.repo.FindExistingLexeme(ctx, userID, req.HighlightedText, req.ResourceName, 0)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	if existingRecognition != nil {
		// Update existing recognition and production cards in place
		cards := []int64{existingRecognition.ID}
		var productionID int64
		existingProduction, err := s.repo.FindExistingLexeme(ctx, userID, req.HighlightedText, req.ResourceName, 1)
		if err == nil {
			productionID = existingProduction.ID
			cards = append(cards, productionID)
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		for _, id := range cards {
			if err := s.repo.UpdateLexemeContent(ctx, id, req.Translation, req.Transcription, req.Context, req.Definition, req.ImageURL, req.Category, req.Note, req.ExtendedContext); err != nil {
				return nil, err
			}
			if err := s.repo.UpdateLexemeVideoLocation(ctx, id, timestampSec, sourceURL); err != nil {
				return nil, err
			}
		}
		if imageURL != "" && strings.HasPrefix(imageURL, "http") {
			s.downloadAndStoreImageAsync(existingRecognition.ID, productionID, imageURL)
		}
		s.learningService.InvalidateCache(ctx, userID)
		s.deleteLexemeLightCache(ctx, userID, existingRecognition.ID)
		s.InvalidateSRSStatsCache(ctx, userID)
		updated, err := s.repo.FindByID(ctx, existingRecognition.ID)
		if err != nil {
			return nil, err
		}
		resDto := s.mapModelToDto(updated)
		resDto.AlreadyExists = true
		return resDto, nil
	}

	cardRecognition := &model.Dictionary{
		UserID:		userID,
		Word:		req.HighlightedText,
		Translation:	req.Translation,
		Transcription:	req.Transcription,
		Context:	req.Context,
		Source:		strings.TrimSpace(req.ResourceName),
		Status:		"new",
		EaseFactor:	2.5,
		Interval:	0,
		CreatedAt:	time.Now(),
		UpdatedAt:	time.Now(),
		Definition:	req.Definition,
		ImageUrl:	imageURL,
		CardType:	0,
		Category:	req.Category,
		TimestampSec:	timestampSec,
		SourceUrl:	sourceURL,
		Note:		strings.TrimSpace(req.Note),
	}

	cardProduction := &model.Dictionary{
		UserID:		userID,
		Word:		req.HighlightedText,
		Translation:	req.Translation,
		Transcription:	req.Transcription,
		Context:	req.Context,
		Source:		strings.TrimSpace(req.ResourceName),
		Status:		"new",
		EaseFactor:	2.5,
		Interval:	0,
		CreatedAt:	time.Now(),
		UpdatedAt:	time.Now(),
		Definition:	req.Definition,
		ImageUrl:	imageURL,
		CardType:	1,
		Category:	req.Category,
		TimestampSec:	timestampSec,
		SourceUrl:	sourceURL,
		Note:		strings.TrimSpace(req.Note),
	}

	if cardRecognition.Category == "" {
		if cached, err := s.repo.FindGlobalPhraseCategories(ctx, []string{req.HighlightedText}); err == nil {
			if c, ok := cached[strings.ToLower(strings.TrimSpace(req.HighlightedText))]; ok && c != "" {
				cardRecognition.Category = c
				cardProduction.Category = c
			}
		}
	}

	if s.redis != nil {
		_ = s.EnsureGroupCountsCache(ctx, userID)
	}

	if err := s.repo.SaveNewPair(ctx, cardRecognition, cardProduction); err != nil {
		return nil, err
	}

	if imageURL != "" && strings.HasPrefix(imageURL, "http") {
		s.downloadAndStoreImageAsync(cardRecognition.ID, cardProduction.ID, imageURL)
	}

	DictionaryAdditions.Inc()

	s.updateLexemeLightCache(ctx, userID, cardRecognition)
	s.updateLexemeLightCache(ctx, userID, cardProduction)

	s.learningService.InvalidateCache(ctx, userID)

	if s.redis != nil {
		s.redis.HIncrBy(ctx, "groups:"+userID.String(), cardRecognition.Source, 1)
	}
	s.invalidateResourceCount(ctx, userID, cardRecognition.Source)
	s.InvalidateSRSStatsCache(ctx, userID)

	return s.mapModelToDto(cardRecognition), nil
}
func (s *VocabularyService) GetAllLexemesPaginated(ctx context.Context, userID uuid.UUID, cursor int64, limit int) (*dto.PaginatedResponse, error) {
	if limit <= 0 || limit > 10000 {
		limit = 50
	}

	lexemes, hasMore, err := s.repo.FindAllLexemesPaginated(ctx, userID, cursor, limit)
	if err != nil {
		return nil, err
	}

	items := make([]dto.DictionaryItemDto, 0, len(lexemes))
	for _, l := range lexemes {
		items = append(items, *s.mapModelToDto(&l))
	}

	var nextCursor *int64
	if hasMore && len(items) > 0 {
		lastID := items[len(items)-1].ID
		nextCursor = &lastID
	}

	return &dto.PaginatedResponse{
		Items:		items,
		NextCursor:	nextCursor,
		HasMore:	hasMore,
	}, nil
}

func (s *VocabularyService) GetAllLexemesLightPaginated(ctx context.Context, userID uuid.UUID, cursor int64, limit int) (*dto.PaginatedResponse, error) {
	if limit <= 0 || limit > 10000 {
		limit = 50
	}

	items, hasMore, err := s.repo.FindAllLexemesLightPaginated(ctx, userID, cursor, limit)
	if err != nil {
		return nil, err
	}

	var nextCursor *int64
	if hasMore && len(items) > 0 {
		lastID := items[len(items)-1].ID
		nextCursor = &lastID
	}

	return &dto.PaginatedResponse{
		Items:		items,
		NextCursor:	nextCursor,
		HasMore:	hasMore,
	}, nil
}

func (s *VocabularyService) GetRandomWord(ctx context.Context, userID uuid.UUID) (*dto.DictionaryItemDto, error) {
	word, err := s.repo.FindRandomWord(ctx, userID)
	if err != nil {
		return nil, err
	}
	if word == nil {
		return nil, nil
	}
	return s.mapModelToDto(word), nil
}

func (s *VocabularyService) updateLexemeLightCache(ctx context.Context, userID uuid.UUID, card *model.Dictionary) {
	if s.redis == nil || card == nil {
		return
	}
	cacheKey := "lexemes:light:hash:" + userID.String()

	if exists, _ := s.redis.Exists(ctx, cacheKey).Result(); exists > 0 {
		item := dto.LexemeLightDto{
			ID:			card.ID,
			HighlightedText:	card.Word,
			TranslatedText:		card.Translation,
			Definition:		card.Definition,
			CardType:		card.CardType,
		}
		if data, err := json.Marshal(item); err == nil {
			s.redis.HSet(ctx, cacheKey, fmt.Sprintf("%d", item.ID), string(data))
		}
	}
}

func (s *VocabularyService) deleteLexemeLightCache(ctx context.Context, userID uuid.UUID, cardID int64) {
	if s.redis != nil {
		cacheKey := "lexemes:light:hash:" + userID.String()
		s.redis.HDel(ctx, cacheKey, fmt.Sprintf("%d", cardID))
	}
}

func (s *VocabularyService) invalidateLexemesLightCache(ctx context.Context, userID uuid.UUID) {
	if s.redis != nil {
		s.redis.Del(ctx, "lexemes:light:hash:"+userID.String())
	}
}

func (s *VocabularyService) GetLexemesByResourcePaginated(ctx context.Context, userID uuid.UUID, name string, cursor int64, limit int) (*dto.PaginatedResponse, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	startDB := time.Now()
	queryCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()

	lexemes, hasMore, err := s.repo.FindLexemesByResourcePaginated(queryCtx, userID, name, cursor, limit)
	if err != nil {
		return nil, err
	}
	dbDuration := time.Since(startDB)

	var totalCount int64
	if s.redis != nil {
		countStr, err := s.redis.HGet(ctx, "groups:"+userID.String(), name).Result()
		if err == nil {
			totalCount, _ = strconv.ParseInt(countStr, 10, 64)
		} else {
			s.logger.Warn("Redis HGet group count miss/err", zap.String("name", name), zap.Error(err))
		}
	}

	if totalCount == 0 {
		dbCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
		count, err := s.repo.CountLexemesByResource(dbCtx, userID, name)
		if err != nil {
			s.logger.Error("CountLexemesByResource fallback failed", zap.String("name", name), zap.Error(err))
		} else {
			totalCount = count
		}
		cancel()
	}

	startMap := time.Now()
	items := make([]dto.DictionaryItemDto, 0, len(lexemes))
	for _, l := range lexemes {
		items = append(items, *s.mapModelToDto(&l))
	}
	mapDuration := time.Since(startMap)

	s.logger.Info("GetLexemesByResourcePaginated timings",
		zap.String("resource", name),
		zap.Duration("db_query", dbDuration),
		zap.Duration("mapping", mapDuration),
		zap.Int("items_count", len(items)),
	)

	var nextCursor *int64
	if hasMore && len(items) > 0 {
		lastID := items[len(items)-1].ID
		nextCursor = &lastID
	}

	return &dto.PaginatedResponse{
		Items:		items,
		NextCursor:	nextCursor,
		HasMore:	hasMore,
		TotalCount:	totalCount,
	}, nil
}

func (s *VocabularyService) DeleteWord(ctx context.Context, userID uuid.UUID, wordID int64) error {

	word, err := s.repo.DeleteWordWithSiblings(ctx, userID, wordID)
	if err != nil {
		return err
	}

	if word != nil {
		s.invalidateResourceCount(ctx, userID, word.Source)
	}

	s.learningService.InvalidateCache(ctx, userID)
	s.deleteLexemeLightCache(ctx, userID, wordID)
	s.InvalidateSRSStatsCache(ctx, userID)

	if s.redis != nil && word != nil {
		if err := s.EnsureGroupCountsCache(ctx, userID); err == nil {
			newCount, _ := s.redis.HIncrBy(ctx, "groups:"+userID.String(), word.Source, -1).Result()
			if newCount <= 0 {
				s.redis.HDel(ctx, "groups:"+userID.String(), word.Source)
			}
		}
	}
	return nil
}

func (s *VocabularyService) DeleteResource(ctx context.Context, userID uuid.UUID, name string) error {
	if err := s.repo.DeleteByResource(ctx, userID, name); err != nil {
		return err
	}

	s.learningService.InvalidateCache(ctx, userID)
	s.invalidateLexemesLightCache(ctx, userID)
	s.InvalidateSRSStatsCache(ctx, userID)

	if s.redis != nil {
		s.redis.HDel(ctx, "groups:"+userID.String(), name)
	}

	s.invalidateResourceCount(ctx, userID, name)
	return nil
}

func (s *VocabularyService) CountLexemesByResource(ctx context.Context, userID uuid.UUID, resourceName string) (int64, error) {
	return s.repo.CountLexemesByResource(ctx, userID, resourceName)
}

func (s *VocabularyService) GetTotalWords(ctx context.Context, userID uuid.UUID) (int64, error) {
	return s.repo.CountTotalWords(ctx, userID)
}

func (s *VocabularyService) ResetAllSRSProgress(ctx context.Context, userID uuid.UUID) (int64, error) {
	affected, err := s.repo.ResetAllSRSProgress(ctx, userID)
	if err != nil {
		return 0, err
	}

	s.learningService.InvalidateCache(ctx, userID)
	s.invalidateLexemesLightCache(ctx, userID)
	s.InvalidateSRSStatsCache(ctx, userID)

	s.logger.Info("SRS progress reset for user",
		zap.String("userId", userID.String()),
		zap.Int64("cardsReset", affected))

	return affected, nil
}

func (s *VocabularyService) ResetAllSRSProgressGlobal(ctx context.Context) (int64, error) {
	affected, err := s.repo.ResetAllSRSProgressGlobal(ctx)
	if err != nil {
		return 0, err
	}

	if s.redis != nil {
		iter := s.redis.Scan(ctx, 0, "srs:stats:*", 0).Iterator()
		for iter.Next(ctx) {
			s.redis.Del(ctx, iter.Val())
		}
	}

	s.logger.Info("Global SRS progress reset", zap.Int64("cardsReset", affected))
	return affected, nil
}

func (s *VocabularyService) GetVocabularyGroups(ctx context.Context, userID uuid.UUID) ([]model.DictionaryGroup, error) {
	if s.redis == nil {
		return s.repo.FindVocabularyGroups(ctx, userID)
	}

	if err := s.EnsureGroupCountsCache(ctx, userID); err != nil {

		s.logger.Error("Failed to ensure group counts cache", zap.Error(err))
		return s.repo.FindVocabularyGroups(ctx, userID)
	}

	cacheKey := "groups:" + userID.String()
	val, err := s.redis.HGetAll(ctx, cacheKey).Result()
	if err != nil {
		return s.repo.FindVocabularyGroups(ctx, userID)
	}

	groups := make([]model.DictionaryGroup, 0)
	for name, countStr := range val {
		count, _ := strconv.Atoi(countStr)
		groups = append(groups, model.DictionaryGroup{
			Name:	name,
			Count:	count,
		})
	}

	sort.Slice(groups, func(i, j int) bool {
		return groups[i].Count > groups[j].Count
	})

	return groups, nil
}

func (s *VocabularyService) EnsureGroupCountsCache(ctx context.Context, userID uuid.UUID) error {
	cacheKey := "groups:" + userID.String()
	lockKey := "lock:groups:" + userID.String()

	exists, err := s.redis.Exists(ctx, cacheKey).Result()
	if err != nil {
		return err
	}

	if exists > 0 {
		return nil
	}

	locked, err := s.redis.SetNX(ctx, lockKey, "1", 10*time.Second).Result()
	if err != nil {
		return err
	}

	if !locked {

		time.Sleep(200 * time.Millisecond)
		if exists, _ := s.redis.Exists(ctx, cacheKey).Result(); exists > 0 {
			return nil
		}
	} else {

		defer s.redis.Del(ctx, lockKey)
	}

	groups, err := s.repo.FindVocabularyGroups(ctx, userID)
	if err != nil {
		return err
	}

	if len(groups) > 0 {
		pipeline := s.redis.Pipeline()

		data := make(map[string]interface{})
		for _, g := range groups {
			data[g.Name] = g.Count
		}
		pipeline.HSet(ctx, cacheKey, data)
		pipeline.Expire(ctx, cacheKey, 24*time.Hour)
		_, err = pipeline.Exec(ctx)
		return err
	}

	return nil
}

func (s *VocabularyService) invalidateResourceCount(ctx context.Context, userID uuid.UUID, name string) {
	if s.redis == nil {
		return
	}
	key := fmt.Sprintf("count:%s:%s", userID.String(), name)
	s.redis.Del(ctx, key)
}

func (s *VocabularyService) mapModelToDto(m *model.Dictionary) *dto.DictionaryItemDto {
	return &dto.DictionaryItemDto{
		ID:			m.ID,
		UserID:			m.UserID,
		HighlightedText:	m.Word,
		TranslatedText:		m.Translation,
		Transcription:		m.Transcription,
		Context:		m.Context,
		ResourceName:		m.Source,
		Status:			m.Status,
		TotalReviews:		m.TotalReviews,
		DifficultyScore:	m.DifficultyScore,
		Definition:		m.Definition,
		ImageUrl:		m.ImageUrl,
		Stability:		m.Stability,
		Retrievability:		m.Retrievability,
		RollingRetention:	m.RollingRetention,
		CardType:		m.CardType,
		Category:		m.Category,
		TimestampSec:		m.TimestampSec,
		SourceUrl:		m.SourceUrl,
		Note:			m.Note,
	}
}

// ErrTranslationErased is returned when an edit would leave a word without the translation it had.
var ErrTranslationErased = errors.New("translation must not be erased")

func (s *VocabularyService) UpdateWord(ctx context.Context, userID uuid.UUID, cardID int64, req dto.UpdateWordRequestDto) (*dto.DictionaryItemDto, error) {
	card, err := s.repo.FindByID(ctx, cardID)
	if err != nil {
		return nil, err
	}
	if card.UserID != userID {
		return nil, repository.ErrCardForbidden
	}

	translation := strings.TrimSpace(req.TranslatedText)
	// Words of a class or an import can come without a translation and are still edited.
	if translation == "" && strings.TrimSpace(card.Translation) != "" {
		return nil, ErrTranslationErased
	}
	definition := strings.TrimSpace(req.Definition)
	contextStr := strings.TrimSpace(req.Context)
	note := strings.TrimSpace(req.Note)

	if err := s.repo.UpdateWordWithSiblings(ctx, userID, card.Word, card.Source, translation, definition, contextStr, note); err != nil {
		return nil, err
	}

	card.Translation = translation
	card.Definition = definition
	card.Context = contextStr
	card.Note = note

	s.learningService.InvalidateCache(ctx, userID)
	s.deleteLexemeLightCache(ctx, userID, cardID)
	s.InvalidateSRSStatsCache(ctx, userID)

	return s.mapModelToDto(card), nil
}

// ImportWords skips duplicates and rows whose text cannot be stored. It fails
// when the database does, or when bad text left nothing to import. Words saved
// before a failure stay, and a repeated import skips them.
func (s *VocabularyService) ImportWords(ctx context.Context, userID uuid.UUID, req dto.ImportWordsRequestDto) (*dto.ImportWordsResponseDto, error) {
	resourceName := strings.TrimSpace(req.ResourceName)
	if resourceName == "" {
		resourceName = "Imported Vocabulary"
	}

	imported := 0
	skipped := 0
	now := time.Now()
	defer func() {
		if imported > 0 {
			s.invalidateAfterImport(context.WithoutCancel(ctx), userID, resourceName)
		}
	}()

	var badText error
	for _, item := range req.Items {
		word := strings.TrimSpace(item.Word)
		if word == "" {
			skipped++
			continue
		}

		_, err := s.repo.FindExistingLexeme(ctx, userID, word, resourceName, 0)
		if err == nil {
			skipped++
			continue
		}
		if repository.InvalidText(err) {
			badText = err
			skipped++
			continue
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}

		translation := strings.TrimSpace(item.Translation)
		definition := strings.TrimSpace(item.Definition)
		contextStr := strings.TrimSpace(item.Context)
		note := strings.TrimSpace(item.Note)

		cardRecognition := &model.Dictionary{
			UserID:		userID,
			Word:		word,
			Translation:	translation,
			Context:	contextStr,
			Source:		resourceName,
			Status:		"new",
			EaseFactor:	2.5,
			Interval:	0,
			CreatedAt:	now,
			UpdatedAt:	now,
			Definition:	definition,
			CardType:	0,
			Note:		note,
		}

		cardProduction := &model.Dictionary{
			UserID:		userID,
			Word:		word,
			Translation:	translation,
			Context:	contextStr,
			Source:		resourceName,
			Status:		"new",
			EaseFactor:	2.5,
			Interval:	0,
			CreatedAt:	now,
			UpdatedAt:	now,
			Definition:	definition,
			CardType:	1,
			Note:		note,
		}
		if err := s.repo.SaveNewPair(ctx, cardRecognition, cardProduction); err != nil {
			if !repository.InvalidText(err) {
				return nil, err
			}
			badText = err
			skipped++
			continue
		}
		imported++
	}
	if imported == 0 && badText != nil {
		return nil, badText
	}

	return &dto.ImportWordsResponseDto{
		ImportedCount:	imported,
		SkippedCount:	skipped,
	}, nil
}

func (s *VocabularyService) invalidateAfterImport(ctx context.Context, userID uuid.UUID, resourceName string) {
	s.learningService.InvalidateCache(ctx, userID)
	s.invalidateLexemesLightCache(ctx, userID)
	s.InvalidateSRSStatsCache(ctx, userID)
	s.invalidateResourceCount(ctx, userID, resourceName)
	if s.redis != nil {
		s.redis.Del(ctx, "groups:"+userID.String())
	}
}
