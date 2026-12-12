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
	ErrAssignmentNotFound  = errors.New("assignment not found")
	ErrAssignmentForbidden = errors.New("forbidden")
)

type AssignmentRepository interface {
	CreateAssignment(ctx context.Context, groupID, ownerID, lessonID uuid.UUID, title, instructions string, dueAt *time.Time) (*model.AssignmentItem, error)
	ListGroupAssignments(ctx context.Context, groupID, requesterID uuid.UUID) ([]model.AssignmentItem, error)
	DeleteAssignment(ctx context.Context, groupID, assignmentID, ownerID uuid.UUID) error
	ListMyPendingAssignments(ctx context.Context, userID uuid.UUID) ([]model.AssignmentItem, error)
	MarkAssignmentOpened(ctx context.Context, assignmentID, userID uuid.UUID) error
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
		CorrectIndex int `json:"correct_index"`
	} `json:"comprehension_questions"`
	GrammarFocus []struct {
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

	for i, q := range payload.ComprehensionQuestions {
		maxScore++
		if ans, ok := comprehensionAnswers[strconv.Itoa(i)]; ok && ans == q.CorrectIndex {
			score++
		}
	}

	for i, g := range payload.GrammarFocus {
		expected := strings.TrimSpace(strings.ToLower(g.ExerciseAnswer))
		if expected == "" {
			continue
		}
		maxScore++
		if ans, ok := grammarAnswers[strconv.Itoa(i)]; ok {
			if strings.TrimSpace(strings.ToLower(ans)) == expected {
				score++
			}
		}
	}

	return score, maxScore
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

	var lessonOwner *uuid.UUID
	var lessonTitle, shareToken, targetLevel, mediaSource string
	err = r.pool.QueryRow(ctx, `
		SELECT user_id, title, share_token, COALESCE(target_level, 'B1'), COALESCE(media_source, '')
		FROM lessons WHERE id = $1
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
	err = r.pool.QueryRow(ctx, `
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
	return &item, nil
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

	rows, err := r.pool.Query(ctx, `
		SELECT
			a.id, a.group_id, a.lesson_id, l.share_token, a.title,
			COALESCE(l.target_level, 'B1'), COALESCE(l.media_source, ''),
			a.instructions, a.due_at, a.created_at
		FROM assignments a
		INNER JOIN lessons l ON l.id = a.lesson_id
		WHERE a.group_id = $1
		ORDER BY a.due_at ASC NULLS LAST, a.created_at DESC
	`, groupID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]model.AssignmentItem, 0)
	indexByID := make(map[uuid.UUID]int)
	assignmentIDs := make([]uuid.UUID, 0)
	for rows.Next() {
		var it model.AssignmentItem
		if err := rows.Scan(
			&it.ID, &it.GroupID, &it.LessonID, &it.ShareToken, &it.Title,
			&it.TargetLevel, &it.MediaSource, &it.Instructions, &it.DueAt, &it.CreatedAt,
		); err != nil {
			return nil, err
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

	isTeacher := myRole == model.GroupRoleTeacher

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
	for sRows.Next() {
		var s studentInfo
		if err := sRows.Scan(&s.userID, &s.email); err != nil {
			return nil, err
		}
		students = append(students, s)
	}
	if err := sRows.Err(); err != nil {
		return nil, err
	}

	// Fetch all attempts for this group's assignments
	attRows, err := r.pool.Query(ctx, `
		SELECT assignment_id, user_id, status, score, max_score, opened_at, completed_at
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
		var att model.AssignmentAttemptSummary
		if err := attRows.Scan(&aid, &uid, &att.Status, &att.Score, &att.MaxScore, &att.OpenedAt, &att.CompletedAt); err != nil {
			return nil, err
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
		ORDER BY a.due_at ASC NULLS LAST, a.created_at DESC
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

func (r *pgAssignmentRepository) MarkAssignmentOpened(ctx context.Context, assignmentID, userID uuid.UUID) error {
	if _, err := r.verifyMemberForAssignment(ctx, assignmentID, userID); err != nil {
		return err
	}

	_, err := r.pool.Exec(ctx, `
		INSERT INTO assignment_attempts (assignment_id, user_id, status, opened_at)
		VALUES ($1, $2, 'opened', NOW())
		ON CONFLICT (assignment_id, user_id) DO NOTHING
	`, assignmentID, userID)
	return err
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
		RETURNING completed_at
	`, assignmentID, userID, score, maxScore, answersJSON).Scan(&completedAt)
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
