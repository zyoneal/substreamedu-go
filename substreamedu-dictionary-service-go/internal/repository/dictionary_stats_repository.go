package repository

import (
	"context"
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
		                       stability_before, difficulty_before, elapsed_days, scheduled_days, state,direction,study_day,predicted_recall,interval_scale,checkpoint)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10,$11,$12,$13,$14,$15)`,
		l.UserID, l.CardID, l.ReviewedAt, l.Rating, l.ResponseTimeMs,
		l.StabilityBefore, l.DifficultyBefore, l.ElapsedDays, l.ScheduledDays, l.State, l.Direction, l.StudyDay, l.PredictedRecall, l.IntervalScale, l.Checkpoint)
	return err
}

// GetUserReviewDates returns the learner's calendar days with a review, newest first.
// Go finds the day: PostgreSQL rejects zone names that its own tzdata lacks, such as
// Europe/Kiev, which browsers still send. SQL only groups the reviews into quarters of an
// hour, because the modern offset of every zone is a multiple of 15 minutes.
func (r *DictionaryRepository) GetUserReviewDates(ctx context.Context, userID uuid.UUID, loc *time.Location) ([]time.Time, error) {
	rows, err := r.db.Query(ctx, `
		SELECT DISTINCT date_bin('15 minutes', reviewed_at, TIMESTAMP '2000-01-01') AS quarter
		FROM review_log
		WHERE user_id = $1
		ORDER BY quarter DESC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var dates []time.Time
	for rows.Next() {
		var quarter time.Time
		if err := rows.Scan(&quarter); err != nil {
			return nil, err
		}
		y, m, d := quarter.In(loc).Date()
		date := time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
		if len(dates) == 0 || !dates[len(dates)-1].Equal(date) {
			dates = append(dates, date)
		}
	}
	return dates, rows.Err()
}

// masteredRepetitions is how many repetitions make a word learned: on the dashboard, in learning groups
// and on the dictionary page (MASTERED_STEPS in DictionaryPage/city/plan.ts). All must show the same counts.
const masteredRepetitions = 5

// GetDictionaryStats counts every word once: the words that are neither new nor learning are mastered.
func (r *DictionaryRepository) GetDictionaryStats(ctx context.Context, userID uuid.UUID, dueCutoff time.Time) (*dto.DictionaryStatsDto, error) {
	plan, err := r.Plan(ctx, userID, dueCutoff, dto.SessionFilter{})
	if err != nil {
		return nil, err
	}
	stats := dto.DictionaryStatsDto{ReviewTiming: plan.ReviewTiming, DueToday: plan.Due, SessionCards: int64(len(plan.IDs)), SessionNewCards: plan.NewCards, SessionNewWords: plan.NewWords}
	stats.SessionDueCards = stats.SessionCards - stats.SessionNewCards
	err = r.db.QueryRow(ctx, `
 SELECT count(*) FILTER(WHERE card_type=0),
        count(*) FILTER(WHERE card_type=0 AND coalesce(status,'new')='new'),
        count(*) FILTER(WHERE card_type=0 AND learned),
        count(*) FILTER(WHERE card_type=1 AND status<>'new'),
        count(*) FILTER(WHERE card_type=1 AND learned)
 FROM (SELECT card_type,status,status='mastered' OR (status='review' AND repetition_level>=$2) AS learned
       FROM dictionary WHERE user_id=$1) d`, userID, masteredRepetitions).Scan(&stats.TotalWords, &stats.NewWords, &stats.Recognition.Mastered, &stats.Production.Started, &stats.Production.Mastered)
	if err != nil {
		return nil, err
	}
	stats.Recognition.Started = int(stats.TotalWords - stats.NewWords)
	stats.LearningWords = int64(stats.Recognition.Started - stats.Recognition.Mastered)
	rows, err := r.db.Query(ctx, `SELECT direction,checkpoint,count(*),count(*) FILTER(WHERE rating=3)
 FROM review_log WHERE user_id=$1 AND checkpoint IS NOT NULL
 GROUP BY direction,checkpoint`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var direction, day int
		var sample dto.RecallSample
		if err := rows.Scan(&direction, &day, &sample.Attempts, &sample.Correct); err != nil {
			return nil, err
		}
		progress := &stats.Recognition
		if direction == 1 {
			progress = &stats.Production
		}
		switch day {
		case 7:
			progress.Day7 = sample
		case 30:
			progress.Day30 = sample
		}
	}
	return &stats, rows.Err()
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
		dueDates = append(dueDates, time.Date(dt.Year(), dt.Month(), dt.Day(), 0, 0, 0, 0, dueCutoff.Location()))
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
			last_reviewed = NULL,first_success = NULL,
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
			last_reviewed = NULL,first_success = NULL,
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
