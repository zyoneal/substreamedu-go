package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

var (
	ErrAlreadySubmitted    = errors.New("assignment already submitted")
	ErrAssignmentNotFound  = errors.New("assignment not found")
	ErrAssignmentForbidden = errors.New("forbidden")
)

type AssignmentRepository interface {
	ReviewSubmission(ctx context.Context, assignmentID, ownerID, studentID uuid.UUID) (*model.StudentAttempt, error)
	SaveFeedback(ctx context.Context, assignmentID, ownerID, studentID uuid.UUID, feedback string) error
	CreateAssignment(ctx context.Context, groupID, ownerID, lessonID uuid.UUID, title, instructions string, dueAt *time.Time) (*model.AssignmentItem, error)
	ListGroupAssignments(ctx context.Context, groupID, requesterID uuid.UUID) ([]model.AssignmentItem, error)
	DeleteAssignment(ctx context.Context, groupID, assignmentID, ownerID uuid.UUID) error
	ListMyPendingAssignments(ctx context.Context, userID uuid.UUID) ([]model.AssignmentItem, error)
	OpenAssignment(ctx context.Context, assignmentID, userID uuid.UUID) (*model.StudentAttempt, error)
	SubmitAssignment(ctx context.Context, assignmentID, userID uuid.UUID, comprehensionAnswers map[string]int, grammarAnswers map[string]string) (*model.SubmitAssignmentResult, error)
}

type pgAssignmentRepository struct {
	pool *pgxpool.Pool
}

func NewAssignmentRepository(pool *pgxpool.Pool) AssignmentRepository {
	return &pgAssignmentRepository{pool: pool}
}

type lessonGradingPayload struct {
	ComprehensionQuestions []struct {
		Question     string `json:"question"`
		CorrectIndex int    `json:"correct_index"`
	} `json:"comprehension_questions"`
	GrammarFocus []struct {
		Gap            string `json:"exercise_gap_fill"`
		ExerciseAnswer string `json:"exercise_answer"`
	} `json:"grammar_focus"`
}

// GradeLessonSubmission scores a student's answers strictly against the authoritative
// lesson JSON stored in Postgres (zero client-side score trust).
func GradeLessonSubmission(contentJSON []byte, comprehensionAnswers map[string]int, grammarAnswers map[string]string) (score int, maxScore int) {
	var payload lessonGradingPayload
	if err := json.Unmarshal(contentJSON, &payload); err != nil {
		return 0, 0
	}

	results := payload.questions()
	payload.count(results, comprehensionAnswers, grammarAnswers)
	for _, q := range results {
		score += q.Correct
	}
	return score, len(results)
}

func (p lessonGradingPayload) questions() []model.QuestionResult {
	var results []model.QuestionResult
	for _, q := range p.ComprehensionQuestions {
		results = append(results, model.QuestionResult{Kind: "quiz", Prompt: q.Question})
	}
	for _, g := range p.GrammarFocus {
		if strings.TrimSpace(g.ExerciseAnswer) != "" {
			results = append(results, model.QuestionResult{Kind: "grammar", Prompt: g.Gap})
		}
	}
	return results
}

func (p lessonGradingPayload) count(results []model.QuestionResult, quiz map[string]int, grammar map[string]string) {
	for i, q := range p.ComprehensionQuestions {
		if ans, ok := quiz[strconv.Itoa(i)]; ok {
			results[i].Answered++
			if ans == q.CorrectIndex {
				results[i].Correct++
			}
		}
	}
	pos := len(p.ComprehensionQuestions)
	for i, g := range p.GrammarFocus {
		expected := strings.TrimSpace(strings.ToLower(g.ExerciseAnswer))
		if expected == "" {
			continue
		}
		if ans := strings.TrimSpace(grammar[strconv.Itoa(i)]); ans != "" {
			results[pos].Answered++
			if strings.ToLower(ans) == expected {
				results[pos].Correct++
			}
		}
		pos++
	}
}

func (r *pgAssignmentRepository) CreateAssignment(ctx context.Context, groupID, ownerID, lessonID uuid.UUID, title, instructions string, dueAt *time.Time) (*model.AssignmentItem, error) {
	var actualOwner uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT owner_id FROM learning_groups WHERE id = $1`, groupID).Scan(&actualOwner)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrGroupNotFound
		}
		return nil, err
	}
	if actualOwner != ownerID {
		return nil, ErrGroupForbidden
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	var lessonOwner *uuid.UUID
	var lessonTitle, shareToken, targetLevel, mediaSource string
	err = tx.QueryRow(ctx, `
		SELECT user_id, title, share_token, COALESCE(target_level, 'B1'), COALESCE(media_source, '')
		FROM lessons WHERE id = $1 FOR SHARE
	`, lessonID).Scan(&lessonOwner, &lessonTitle, &shareToken, &targetLevel, &mediaSource)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrLessonNotFound
		}
		return nil, err
	}
	if lessonOwner != nil && *lessonOwner != ownerID {
		return nil, ErrGroupForbidden
	}

	finalTitle := strings.TrimSpace(title)
	if finalTitle == "" {
		finalTitle = lessonTitle
	}

	var item model.AssignmentItem
	err = tx.QueryRow(ctx, `
		INSERT INTO assignments (group_id, lesson_id, created_by, title, instructions, due_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, group_id, lesson_id, title, instructions, due_at, created_at
	`, groupID, lessonID, ownerID, finalTitle, strings.TrimSpace(instructions), dueAt).Scan(
		&item.ID, &item.GroupID, &item.LessonID, &item.Title, &item.Instructions, &item.DueAt, &item.CreatedAt,
	)
	if err != nil {
		return nil, err
	}

	item.ShareToken = shareToken
	item.TargetLevel = targetLevel
	item.MediaSource = mediaSource
	return &item, tx.Commit(ctx)
}

func (r *pgAssignmentRepository) ListGroupAssignments(ctx context.Context, groupID, requesterID uuid.UUID) ([]model.AssignmentItem, error) {
	var myRole string
	err := r.pool.QueryRow(ctx, `
		SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2
	`, groupID, requesterID).Scan(&myRole)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			var exists bool
			if eErr := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM learning_groups WHERE id = $1)`, groupID).Scan(&exists); eErr == nil && exists {
				return nil, ErrGroupForbidden
			}
			return nil, ErrGroupNotFound
		}
		return nil, err
	}

	isTeacher := myRole == model.GroupRoleTeacher
	plans := make(map[uuid.UUID]lessonGradingPayload)
	rows, err := r.pool.Query(ctx, `
		SELECT
			a.id, a.group_id, a.lesson_id, l.share_token, a.title,
			COALESCE(l.target_level, 'B1'), COALESCE(l.media_source, ''),
			a.instructions, a.due_at, a.created_at, CASE WHEN $2 THEN l.content END
		FROM assignments a
		INNER JOIN lessons l ON l.id = a.lesson_id
		WHERE a.group_id = $1
		ORDER BY a.due_at ASC NULLS LAST, a.created_at DESC
	`, groupID, isTeacher)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]model.AssignmentItem, 0)
	indexByID := make(map[uuid.UUID]int)
	assignmentIDs := make([]uuid.UUID, 0)
	for rows.Next() {
		var it model.AssignmentItem
		var content []byte
		if err := rows.Scan(
			&it.ID, &it.GroupID, &it.LessonID, &it.ShareToken, &it.Title,
			&it.TargetLevel, &it.MediaSource, &it.Instructions, &it.DueAt, &it.CreatedAt, &content,
		); err != nil {
			return nil, err
		}
		if isTeacher {
			var plan lessonGradingPayload
			if err := json.Unmarshal(content, &plan); err != nil {
				return nil, err
			}
			plans[it.ID] = plan
			it.QuestionResults = plan.questions()
		}
		indexByID[it.ID] = len(items)
		assignmentIDs = append(assignmentIDs, it.ID)
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(items) == 0 {
		return items, nil
	}

	if !isTeacher {
		// Load only the requesting student's own attempts
		attRows, err := r.pool.Query(ctx, `
			SELECT assignment_id, status, score, max_score, opened_at, completed_at
			FROM assignment_attempts
			WHERE user_id = $1 AND assignment_id = ANY($2)
		`, requesterID, assignmentIDs)
		if err != nil {
			return nil, err
		}
		defer attRows.Close()

		for attRows.Next() {
			var aid uuid.UUID
			var att model.AssignmentAttemptSummary
			att.UserID = requesterID
			if err := attRows.Scan(&aid, &att.Status, &att.Score, &att.MaxScore, &att.OpenedAt, &att.CompletedAt); err != nil {
				return nil, err
			}
			if idx, ok := indexByID[aid]; ok {
				attCopy := att
				items[idx].MyAttempt = &attCopy
			}
		}
		return items, attRows.Err()
	}

	// Teacher view: build student x assignment matrix
	type studentInfo struct {
		userID uuid.UUID
		email  string
	}
	sRows, err := r.pool.Query(ctx, `
		SELECT user_id, user_email
		FROM group_members
		WHERE group_id = $1 AND role = 'student'
		ORDER BY joined_at ASC
	`, groupID)
	if err != nil {
		return nil, err
	}
	defer sRows.Close()

	students := make([]studentInfo, 0)
	enrolled := make(map[uuid.UUID]bool)
	for sRows.Next() {
		var s studentInfo
		if err := sRows.Scan(&s.userID, &s.email); err != nil {
			return nil, err
		}
		students = append(students, s)
		enrolled[s.userID] = true
	}
	if err := sRows.Err(); err != nil {
		return nil, err
	}

	// Fetch all attempts for this group's assignments
	attRows, err := r.pool.Query(ctx, `
		SELECT assignment_id, user_id, status, score, max_score, opened_at, completed_at, answers
		FROM assignment_attempts
		WHERE assignment_id = ANY($1)
	`, assignmentIDs)
	if err != nil {
		return nil, err
	}
	defer attRows.Close()

	type attKey struct {
		assignmentID uuid.UUID
		userID       uuid.UUID
	}
	attemptsMap := make(map[attKey]model.AssignmentAttemptSummary)
	for attRows.Next() {
		var aid, uid uuid.UUID
		var answers []byte
		var att model.AssignmentAttemptSummary
		if err := attRows.Scan(&aid, &uid, &att.Status, &att.Score, &att.MaxScore, &att.OpenedAt, &att.CompletedAt, &answers); err != nil {
			return nil, err
		}
		if enrolled[uid] && att.Status == model.AttemptStatusCompleted {
			var saved struct {
				Comprehension map[string]int    `json:"comprehension"`
				Grammar       map[string]string `json:"grammar"`
			}
			if err := json.Unmarshal(answers, &saved); err != nil {
				return nil, err
			}
			plans[aid].count(items[indexByID[aid]].QuestionResults, saved.Comprehension, saved.Grammar)
		}
		att.UserID = uid
		attemptsMap[attKey{assignmentID: aid, userID: uid}] = att
	}
	if err := attRows.Err(); err != nil {
		return nil, err
	}

	for i := range items {
		items[i].TotalStudents = len(students)
		matrix := make([]model.AssignmentAttemptSummary, 0, len(students))
		for _, s := range students {
			if existing, ok := attemptsMap[attKey{assignmentID: items[i].ID, userID: s.userID}]; ok {
				existing.Email = s.email
				if existing.Status == model.AttemptStatusCompleted {
					items[i].CompletedCount++
				} else if existing.Status == model.AttemptStatusOpened {
					items[i].OpenedCount++
				}
				matrix = append(matrix, existing)
			} else {
				matrix = append(matrix, model.AssignmentAttemptSummary{
					UserID: s.userID,
					Email:  s.email,
					Status: model.AttemptStatusNotStarted,
				})
			}
		}
		items[i].Attempts = matrix
	}

	return items, nil
}

func (r *pgAssignmentRepository) DeleteAssignment(ctx context.Context, groupID, assignmentID, ownerID uuid.UUID) error {
	var actualOwner uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT owner_id FROM learning_groups WHERE id = $1`, groupID).Scan(&actualOwner)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrGroupNotFound
		}
		return err
	}
	if actualOwner != ownerID {
		return ErrGroupForbidden
	}

	tag, err := r.pool.Exec(ctx, `DELETE FROM assignments WHERE id = $1 AND group_id = $2`, assignmentID, groupID)
	if attemptReferenceConflict(err) {
		return ErrAttemptsExist
	}
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrAssignmentNotFound
	}
	return nil
}

func (r *pgAssignmentRepository) ListMyPendingAssignments(ctx context.Context, userID uuid.UUID) ([]model.AssignmentItem, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT
			a.id, a.group_id, g.name, a.lesson_id, l.share_token, a.title,
			COALESCE(l.target_level, 'B1'), COALESCE(l.media_source, ''),
			a.instructions, a.due_at, a.created_at,
			COALESCE(att.status, 'not_started'), att.score, att.max_score, att.opened_at, att.completed_at
		FROM assignments a
		INNER JOIN learning_groups g ON g.id = a.group_id
		INNER JOIN group_members gm ON gm.group_id = a.group_id AND gm.user_id = $1 AND gm.role = 'student'
		INNER JOIN lessons l ON l.id = a.lesson_id
		LEFT JOIN assignment_attempts att ON att.assignment_id = a.id AND att.user_id = $1
		WHERE COALESCE(att.status, 'not_started') != 'completed'
		-- Interleave nearest overdue and upcoming work before applying the limit.
		ORDER BY a.due_at IS NULL,
			ROW_NUMBER() OVER (
				PARTITION BY a.due_at < NOW()
				ORDER BY ABS(EXTRACT(EPOCH FROM (a.due_at - NOW()))), a.created_at DESC, a.id
			),
			a.due_at
		LIMIT 20
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]model.AssignmentItem, 0)
	for rows.Next() {
		var it model.AssignmentItem
		var att model.AssignmentAttemptSummary
		att.UserID = userID
		if err := rows.Scan(
			&it.ID, &it.GroupID, &it.GroupName, &it.LessonID, &it.ShareToken, &it.Title,
			&it.TargetLevel, &it.MediaSource, &it.Instructions, &it.DueAt, &it.CreatedAt,
			&att.Status, &att.Score, &att.MaxScore, &att.OpenedAt, &att.CompletedAt,
		); err != nil {
			return nil, err
		}
		attCopy := att
		it.MyAttempt = &attCopy
		items = append(items, it)
	}
	return items, rows.Err()
}

func (r *pgAssignmentRepository) verifyMemberForAssignment(ctx context.Context, assignmentID, userID uuid.UUID) ([]byte, error) {
	var content []byte
	err := r.pool.QueryRow(ctx, `
		SELECT l.content
		FROM assignments a
		INNER JOIN group_members gm ON gm.group_id = a.group_id AND gm.user_id = $2
		INNER JOIN lessons l ON l.id = a.lesson_id
		WHERE a.id = $1
	`, assignmentID, userID).Scan(&content)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			var exists bool
			if eErr := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM assignments WHERE id = $1)`, assignmentID).Scan(&exists); eErr == nil && exists {
				return nil, ErrAssignmentForbidden
			}
			return nil, ErrAssignmentNotFound
		}
		return nil, err
	}
	return content, nil
}

func (r *pgAssignmentRepository) OpenAssignment(ctx context.Context, assignmentID, userID uuid.UUID) (*model.StudentAttempt, error) {
	_, err := r.pool.Exec(ctx, `
        INSERT INTO assignment_attempts (assignment_id, user_id, status, opened_at)
        SELECT a.id, gm.user_id, 'opened', NOW()
        FROM assignments a JOIN group_members gm ON gm.group_id=a.group_id AND gm.user_id=$2
        WHERE a.id=$1
        ON CONFLICT (assignment_id, user_id) DO NOTHING
    `, assignmentID, userID)
	if attemptReferenceConflict(err) {
		return nil, ErrAssignmentNotFound
	}
	if err != nil {
		return nil, err
	}
	return scanAttempt(r.pool.QueryRow(ctx, attemptSelect+` WHERE a.id=$1 AND att.user_id=$2`, assignmentID, userID))
}

const attemptSelect = `
 SELECT a.id,a.lesson_id,g.name,att.status,COALESCE(att.score,0),COALESCE(att.max_score,0),att.completed_at,att.answers,att.feedback
 FROM assignment_attempts att JOIN assignments a ON a.id=att.assignment_id
 JOIN learning_groups g ON g.id=a.group_id
 JOIN group_members gm ON gm.group_id=a.group_id AND gm.user_id=att.user_id`

const reviewFilter = `
 WHERE a.id=$1 AND g.owner_id=$2 AND att.user_id=$3
 AND att.assignment_id=a.id AND att.status='completed'
 AND gm.user_id=att.user_id AND gm.role='student'`

func (r *pgAssignmentRepository) ReviewSubmission(ctx context.Context, assignmentID, ownerID, studentID uuid.UUID) (*model.StudentAttempt, error) {
	return scanAttempt(r.pool.QueryRow(ctx, attemptSelect+reviewFilter, assignmentID, ownerID, studentID))
}

func (r *pgAssignmentRepository) SaveFeedback(ctx context.Context, assignmentID, ownerID, studentID uuid.UUID, feedback string) error {
	tag, err := r.pool.Exec(ctx, `UPDATE assignment_attempts att SET feedback=$4
 FROM assignments a JOIN learning_groups g ON g.id=a.group_id
 JOIN group_members gm ON gm.group_id=a.group_id`+reviewFilter, assignmentID, ownerID, studentID, feedback)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrAssignmentNotFound
	}
	return nil
}

func scanAttempt(row pgx.Row) (*model.StudentAttempt, error) {
	var attempt model.StudentAttempt
	err := row.Scan(&attempt.AssignmentID, &attempt.LessonID, &attempt.GroupName, &attempt.Status,
		&attempt.Score, &attempt.MaxScore, &attempt.CompletedAt, &attempt.Answers, &attempt.Feedback)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrAssignmentNotFound
	}
	if err != nil {
		return nil, err
	}
	return &attempt, nil
}

func (r *pgAssignmentRepository) SubmitAssignment(ctx context.Context, assignmentID, userID uuid.UUID, comprehensionAnswers map[string]int, grammarAnswers map[string]string) (*model.SubmitAssignmentResult, error) {
	content, err := r.verifyMemberForAssignment(ctx, assignmentID, userID)
	if err != nil {
		return nil, err
	}

	score, maxScore := GradeLessonSubmission(content, comprehensionAnswers, grammarAnswers)

	answersJSON, err := json.Marshal(map[string]any{
		"comprehension": comprehensionAnswers,
		"grammar":       grammarAnswers,
	})
	if err != nil {
		return nil, fmt.Errorf("marshal answers: %w", err)
	}

	var completedAt time.Time
	err = r.pool.QueryRow(ctx, `
		INSERT INTO assignment_attempts (assignment_id, user_id, status, score, max_score, answers, opened_at, completed_at)
		VALUES ($1, $2, 'completed', $3, $4, $5, NOW(), NOW())
		ON CONFLICT (assignment_id, user_id) DO UPDATE SET
			status = 'completed',
			score = EXCLUDED.score,
			max_score = EXCLUDED.max_score,
			answers = EXCLUDED.answers,
			completed_at = NOW()
        WHERE assignment_attempts.status = 'opened'
		RETURNING completed_at
	`, assignmentID, userID, score, maxScore, answersJSON).Scan(&completedAt)
	if attemptReferenceConflict(err) {
		return nil, ErrAssignmentNotFound
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrAlreadySubmitted
	}
	if err != nil {
		return nil, err
	}

	return &model.SubmitAssignmentResult{
		AssignmentID: assignmentID,
		Status:       model.AttemptStatusCompleted,
		Score:        score,
		MaxScore:     maxScore,
		CompletedAt:  completedAt,
	}, nil
}
