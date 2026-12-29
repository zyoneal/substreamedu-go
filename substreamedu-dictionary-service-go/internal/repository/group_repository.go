package repository

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

var (
	ErrAttemptsExist     = errors.New("assignment has student attempts")
	ErrGroupNotFound     = errors.New("group not found")
	ErrGroupForbidden    = errors.New("forbidden")
	ErrLessonNotFound    = errors.New("lesson not found")
	ErrCannotRemoveOwner = errors.New("cannot remove group owner")
	ErrOwnerCannotLeave  = errors.New("group owner cannot leave; delete the group instead")
	ErrGroupLimitReached = errors.New("maximum number of groups reached")
	ErrGroupFull         = errors.New("group has reached the maximum number of members")
)

const (
	MaxGroupsPerTeacher = 100
	MaxMembersPerGroup  = 200
)

// Unambiguous uppercase Crockford-style alphabet (excludes 0, O, 1, I, L)
const inviteCodeAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

func GenerateInviteCode() (string, error) {
	buf := make([]byte, 8)
	max := big.NewInt(int64(len(inviteCodeAlphabet)))
	for i := 0; i < 8; i++ {
		n, err := rand.Int(rand.Reader, max)
		if err != nil {
			return "", err
		}
		buf[i] = inviteCodeAlphabet[n.Int64()]
	}
	return fmt.Sprintf("%s-%s", string(buf[:4]), string(buf[4:])), nil
}

func NormalizeInviteCode(raw string) string {
	cleaned := strings.ToUpper(strings.TrimSpace(raw))
	cleaned = strings.ReplaceAll(cleaned, " ", "")
	cleaned = strings.ReplaceAll(cleaned, "-", "")
	if len(cleaned) == 8 {
		return cleaned[:4] + "-" + cleaned[4:]
	}
	return cleaned
}

type GroupRepository interface {
	CreateGroup(ctx context.Context, ownerID uuid.UUID, ownerEmail, name, description, targetLevel string) (*model.LearningGroup, error)
	ListGroupsForUser(ctx context.Context, userID uuid.UUID) ([]model.LearningGroup, error)
	GetGroupDetail(ctx context.Context, groupID, requesterID uuid.UUID) (*model.GroupDetail, error)
	JoinByInviteCode(ctx context.Context, userID uuid.UUID, userEmail, inviteCode string) (*model.LearningGroup, bool, error)
	DeleteGroup(ctx context.Context, groupID, ownerID uuid.UUID) error
	UpdateGroupSettings(ctx context.Context, groupID, ownerID uuid.UUID, meetingURL, scheduleNote string) error
	RegenerateInviteCode(ctx context.Context, groupID, ownerID uuid.UUID) (string, error)
	RemoveMember(ctx context.Context, groupID, ownerID, memberID uuid.UUID) error
	LeaveGroup(ctx context.Context, groupID, userID uuid.UUID) error
	AssignLesson(ctx context.Context, groupID, ownerID, lessonID uuid.UUID) error
	UnassignLesson(ctx context.Context, groupID, ownerID, lessonID uuid.UUID) error
}

type pgGroupRepository struct {
	pool *pgxpool.Pool
}

func NewGroupRepository(pool *pgxpool.Pool) GroupRepository {
	return &pgGroupRepository{pool: pool}
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

func (r *pgGroupRepository) CreateGroup(ctx context.Context, ownerID uuid.UUID, ownerEmail, name, description, targetLevel string) (*model.LearningGroup, error) {
	if targetLevel == "" {
		targetLevel = "B1"
	}

	var ownedCount int
	if err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM learning_groups WHERE owner_id = $1`, ownerID).Scan(&ownedCount); err != nil {
		return nil, fmt.Errorf("count owned groups: %w", err)
	}
	if ownedCount >= MaxGroupsPerTeacher {
		return nil, ErrGroupLimitReached
	}

	const maxAttempts = 5
	for attempt := 0; attempt < maxAttempts; attempt++ {
		code, err := GenerateInviteCode()
		if err != nil {
			return nil, fmt.Errorf("generate invite code: %w", err)
		}

		tx, err := r.pool.Begin(ctx)
		if err != nil {
			return nil, err
		}

		var grp model.LearningGroup
		err = tx.QueryRow(ctx, `
			INSERT INTO learning_groups (owner_id, owner_email, name, description, target_level, invite_code)
			VALUES ($1, $2, $3, $4, $5, $6)
			RETURNING id, owner_id, owner_email, name, description, target_level, invite_code, created_at, updated_at
		`, ownerID, ownerEmail, name, description, targetLevel, code).Scan(
			&grp.ID, &grp.OwnerID, &grp.OwnerEmail, &grp.Name, &grp.Description,
			&grp.TargetLevel, &grp.InviteCode, &grp.CreatedAt, &grp.UpdatedAt,
		)
		if err != nil {
			_ = tx.Rollback(ctx)
			if isUniqueViolation(err) {
				continue
			}
			return nil, err
		}

		_, err = tx.Exec(ctx, `
			INSERT INTO group_members (group_id, user_id, user_email, role)
			VALUES ($1, $2, $3, $4)
		`, grp.ID, ownerID, ownerEmail, model.GroupRoleTeacher)
		if err != nil {
			_ = tx.Rollback(ctx)
			return nil, err
		}

		if err := tx.Commit(ctx); err != nil {
			return nil, err
		}

		grp.MyRole = model.GroupRoleTeacher
		grp.MemberCount = 1
		grp.LessonCount = 0
		return &grp, nil
	}

	return nil, errors.New("failed to generate unique invite code")
}

func (r *pgGroupRepository) ListGroupsForUser(ctx context.Context, userID uuid.UUID) ([]model.LearningGroup, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT
			g.id,
			g.owner_id,
			g.owner_email,
			g.name,
			g.description,
			g.target_level,
			CASE WHEN m.role = 'teacher' THEN g.invite_code ELSE '' END AS invite_code,
			m.role AS my_role,
			(SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id) AS member_count,
			(SELECT COUNT(*) FROM assignments a WHERE a.group_id = g.id) AS lesson_count,
			g.created_at,
			g.updated_at
		FROM learning_groups g
		INNER JOIN group_members m ON m.group_id = g.id AND m.user_id = $1
		ORDER BY g.created_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	groups := make([]model.LearningGroup, 0)
	for rows.Next() {
		var g model.LearningGroup
		if err := rows.Scan(
			&g.ID, &g.OwnerID, &g.OwnerEmail, &g.Name, &g.Description,
			&g.TargetLevel, &g.InviteCode, &g.MyRole, &g.MemberCount,
			&g.LessonCount, &g.CreatedAt, &g.UpdatedAt,
		); err != nil {
			return nil, err
		}
		groups = append(groups, g)
	}
	return groups, rows.Err()
}

func (r *pgGroupRepository) GetGroupDetail(ctx context.Context, groupID, requesterID uuid.UUID) (*model.GroupDetail, error) {
	var grp model.LearningGroup
	var myRole string

	err := r.pool.QueryRow(ctx, `
		SELECT
			g.id, g.owner_id, g.owner_email, g.name, g.description, g.target_level,
			g.meeting_url, g.schedule_note,
			CASE WHEN m.role = 'teacher' THEN g.invite_code ELSE '' END AS invite_code,
			m.role,
			(SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id) AS member_count,
			(SELECT COUNT(*) FROM assignments a WHERE a.group_id = g.id) AS lesson_count,
			g.created_at, g.updated_at
		FROM learning_groups g
		INNER JOIN group_members m ON m.group_id = g.id AND m.user_id = $2
		WHERE g.id = $1
	`, groupID, requesterID).Scan(
		&grp.ID, &grp.OwnerID, &grp.OwnerEmail, &grp.Name, &grp.Description,
		&grp.TargetLevel, &grp.MeetingURL, &grp.ScheduleNote, &grp.InviteCode, &myRole, &grp.MemberCount,
		&grp.LessonCount, &grp.CreatedAt, &grp.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			// Distinguish 404 vs 403
			var exists bool
			if eErr := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM learning_groups WHERE id = $1)`, groupID).Scan(&exists); eErr == nil && exists {
				return nil, ErrGroupForbidden
			}
			return nil, ErrGroupNotFound
		}
		return nil, err
	}
	grp.MyRole = myRole

	isTeacher := myRole == model.GroupRoleTeacher
	since := time.Now().UTC().AddDate(0, 0, -7)

	memberRows, err := r.pool.Query(ctx, `
		WITH target_members AS (
			SELECT user_id, user_email, role, joined_at
			FROM group_members
			WHERE group_id = $1
		),
		member_dict AS (
			SELECT
				d.user_id,
				COUNT(*) FILTER (WHERE d.card_type = 0) AS total_words,
				COUNT(*) FILTER (WHERE d.status NOT IN ('new','learning') AND (d.status = 'mastered' OR COALESCE(d.repetition_level, 0) >= $3) AND d.card_type = 0) AS mastered_words,
				COUNT(*) FILTER (WHERE d.status NOT IN ('new', 'mastered') AND (d.status='learning' OR COALESCE(d.repetition_level, 0) < $3) AND d.card_type = 0) AS learning_words
			FROM dictionary d
			WHERE d.user_id IN (SELECT user_id FROM target_members)
			GROUP BY d.user_id
		),
		member_reviews AS (
			SELECT
				rl.user_id,
				COUNT(*) FILTER (WHERE rl.reviewed_at >= $2) AS reviews_7d,
				MAX(rl.reviewed_at) AS last_active_at
			FROM review_log rl
			WHERE rl.user_id IN (SELECT user_id FROM target_members)
			GROUP BY rl.user_id
		),
		member_overdue AS (
			SELECT
				tm.user_id,
				COUNT(a.id) AS overdue_count
			FROM target_members tm
			INNER JOIN assignments a ON a.group_id = $1 AND a.due_at IS NOT NULL AND a.due_at < NOW()
			LEFT JOIN assignment_attempts att ON att.assignment_id = a.id AND att.user_id = tm.user_id
			WHERE tm.role = 'student' AND COALESCE(att.status, 'not_started') != 'completed'
			GROUP BY tm.user_id
		)
		SELECT
			tm.user_id,
			tm.user_email,
			tm.role,
			tm.joined_at,
			COALESCE(md.total_words, 0) AS total_words,
			COALESCE(md.mastered_words, 0) AS mastered_words,
			COALESCE(md.learning_words, 0) AS learning_words,
			COALESCE(mr.reviews_7d, 0) AS reviews_7d,
			COALESCE(mo.overdue_count, 0) AS overdue_count,
			mr.last_active_at
		FROM target_members tm
		LEFT JOIN member_dict md ON md.user_id = tm.user_id
		LEFT JOIN member_reviews mr ON mr.user_id = tm.user_id
		LEFT JOIN member_overdue mo ON mo.user_id = tm.user_id
		ORDER BY CASE WHEN tm.role = 'teacher' THEN 0 ELSE 1 END, tm.joined_at ASC
	`, groupID, since, masteredRepetitions)
	if err != nil {
		return nil, err
	}
	defer memberRows.Close()

	atRiskCutoff := time.Now().UTC().AddDate(0, 0, -5)
	members := make([]model.GroupMemberProgress, 0)
	for memberRows.Next() {
		var mp model.GroupMemberProgress
		if err := memberRows.Scan(
			&mp.UserID, &mp.Email, &mp.Role, &mp.JoinedAt,
			&mp.TotalWords, &mp.MasteredWords, &mp.LearningWords,
			&mp.ReviewsLast7Days, &mp.OverdueCount, &mp.LastActiveAt,
		); err != nil {
			return nil, err
		}
		if mp.Role == model.GroupRoleStudent {
			inactiveTooLong := mp.JoinedAt.Before(atRiskCutoff) && mp.ReviewsLast7Days == 0 && (mp.LastActiveAt == nil || mp.LastActiveAt.Before(atRiskCutoff))
			mp.IsAtRisk = mp.OverdueCount >= 2 || inactiveTooLong
		}
		// Only expose individual telemetry to teachers or to the member themselves
		if !isTeacher && mp.UserID != requesterID {
			mp.TotalWords = 0
			mp.MasteredWords = 0
			mp.LearningWords = 0
			mp.ReviewsLast7Days = 0
			mp.OverdueCount = 0
			mp.IsAtRisk = false
			mp.LastActiveAt = nil
		}
		members = append(members, mp)
	}
	if err := memberRows.Err(); err != nil {
		return nil, err
	}

	lessonRows, err := r.pool.Query(ctx, `
		SELECT
			l.id,
			l.share_token,
			l.title,
			COALESCE(l.target_level, 'B1'),
			COALESCE(l.media_source, ''),
			gl.assigned_at
		FROM group_lessons gl
		INNER JOIN lessons l ON l.id = gl.lesson_id
		WHERE gl.group_id = $1
		ORDER BY gl.assigned_at DESC
	`, groupID)
	if err != nil {
		return nil, err
	}
	defer lessonRows.Close()

	lessons := make([]model.GroupLessonItem, 0)
	for lessonRows.Next() {
		var item model.GroupLessonItem
		if err := lessonRows.Scan(
			&item.LessonID, &item.ShareToken, &item.Title,
			&item.TargetLevel, &item.MediaSource, &item.AssignedAt,
		); err != nil {
			return nil, err
		}
		lessons = append(lessons, item)
	}
	if err := lessonRows.Err(); err != nil {
		return nil, err
	}

	return &model.GroupDetail{
		Group:   grp,
		MyRole:  myRole,
		Members: members,
		Lessons: lessons,
	}, nil
}

func (r *pgGroupRepository) JoinByInviteCode(ctx context.Context, userID uuid.UUID, userEmail, inviteCode string) (*model.LearningGroup, bool, error) {
	normalized := NormalizeInviteCode(inviteCode)
	if normalized == "" {
		return nil, false, ErrGroupNotFound
	}

	var grp model.LearningGroup
	err := r.pool.QueryRow(ctx, `
		SELECT id, owner_id, owner_email, name, description, target_level, created_at, updated_at
		FROM learning_groups
		WHERE invite_code = $1
	`, normalized).Scan(
		&grp.ID, &grp.OwnerID, &grp.OwnerEmail, &grp.Name, &grp.Description,
		&grp.TargetLevel, &grp.CreatedAt, &grp.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, false, ErrGroupNotFound
		}
		return nil, false, err
	}

	var existingMember bool
	if err := r.pool.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2)
	`, grp.ID, userID).Scan(&existingMember); err != nil {
		return nil, false, err
	}

	if existingMember {
		if userEmail != "" {
			_, _ = r.pool.Exec(ctx, `
				UPDATE group_members SET user_email = $3
				WHERE group_id = $1 AND user_id = $2 AND user_email != $3
			`, grp.ID, userID, userEmail)
		}
	} else {
		var memberCount int
		if err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM group_members WHERE group_id = $1`, grp.ID).Scan(&memberCount); err != nil {
			return nil, false, err
		}
		if memberCount >= MaxMembersPerGroup {
			return nil, false, ErrGroupFull
		}

		tag, err := r.pool.Exec(ctx, `
			INSERT INTO group_members (group_id, user_id, user_email, role)
			VALUES ($1, $2, $3, $4)
			ON CONFLICT (group_id, user_id) DO NOTHING
		`, grp.ID, userID, userEmail, model.GroupRoleStudent)
		if err != nil {
			return nil, false, err
		}
		if tag.RowsAffected() == 0 {
			existingMember = true
		}
	}

	alreadyMember := existingMember
	if grp.OwnerID == userID {
		grp.MyRole = model.GroupRoleTeacher
	} else {
		grp.MyRole = model.GroupRoleStudent
	}

	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM group_members WHERE group_id = $1`, grp.ID).Scan(&grp.MemberCount)
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM assignments WHERE group_id = $1`, grp.ID).Scan(&grp.LessonCount)

	return &grp, alreadyMember, nil
}

// The same foreign key guards direct deletes and cascades through the group.
func attemptReferenceConflict(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503" && pgErr.ConstraintName == "attempts_protect_assignment"
}

func (r *pgGroupRepository) DeleteGroup(ctx context.Context, groupID, ownerID uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM learning_groups WHERE id = $1 AND owner_id = $2`, groupID, ownerID)
	if attemptReferenceConflict(err) {
		return ErrAttemptsExist
	}
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		var exists bool
		if eErr := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM learning_groups WHERE id = $1)`, groupID).Scan(&exists); eErr == nil && exists {
			return ErrGroupForbidden
		}
		return ErrGroupNotFound
	}
	return nil
}

func (r *pgGroupRepository) UpdateGroupSettings(ctx context.Context, groupID, ownerID uuid.UUID, meetingURL, scheduleNote string) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE learning_groups
		SET meeting_url = $1, schedule_note = $2, updated_at = NOW()
		WHERE id = $3 AND owner_id = $4
	`, strings.TrimSpace(meetingURL), strings.TrimSpace(scheduleNote), groupID, ownerID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		var exists bool
		if eErr := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM learning_groups WHERE id = $1)`, groupID).Scan(&exists); eErr == nil && exists {
			return ErrGroupForbidden
		}
		return ErrGroupNotFound
	}
	return nil
}

func (r *pgGroupRepository) RegenerateInviteCode(ctx context.Context, groupID, ownerID uuid.UUID) (string, error) {
	const maxAttempts = 5
	for attempt := 0; attempt < maxAttempts; attempt++ {
		code, err := GenerateInviteCode()
		if err != nil {
			return "", err
		}
		tag, err := r.pool.Exec(ctx, `
			UPDATE learning_groups
			SET invite_code = $1, updated_at = NOW()
			WHERE id = $2 AND owner_id = $3
		`, code, groupID, ownerID)
		if err != nil {
			if isUniqueViolation(err) {
				continue
			}
			return "", err
		}
		if tag.RowsAffected() == 0 {
			var exists bool
			if eErr := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM learning_groups WHERE id = $1)`, groupID).Scan(&exists); eErr == nil && exists {
				return "", ErrGroupForbidden
			}
			return "", ErrGroupNotFound
		}
		return code, nil
	}
	return "", errors.New("failed to regenerate unique invite code")
}

func (r *pgGroupRepository) RemoveMember(ctx context.Context, groupID, ownerID, memberID uuid.UUID) error {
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
	if memberID == ownerID {
		return ErrCannotRemoveOwner
	}

	_, err = r.pool.Exec(ctx, `DELETE FROM group_members WHERE group_id = $1 AND user_id = $2`, groupID, memberID)
	return err
}

func (r *pgGroupRepository) LeaveGroup(ctx context.Context, groupID, userID uuid.UUID) error {
	var actualOwner uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT owner_id FROM learning_groups WHERE id = $1`, groupID).Scan(&actualOwner)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrGroupNotFound
		}
		return err
	}
	if actualOwner == userID {
		return ErrOwnerCannotLeave
	}

	_, err = r.pool.Exec(ctx, `DELETE FROM group_members WHERE group_id = $1 AND user_id = $2`, groupID, userID)
	return err
}

func (r *pgGroupRepository) AssignLesson(ctx context.Context, groupID, ownerID, lessonID uuid.UUID) error {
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

	var lessonOwner *uuid.UUID
	err = r.pool.QueryRow(ctx, `SELECT user_id FROM lessons WHERE id = $1`, lessonID).Scan(&lessonOwner)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrLessonNotFound
		}
		return err
	}
	if lessonOwner != nil && *lessonOwner != ownerID {
		return ErrGroupForbidden
	}

	_, err = r.pool.Exec(ctx, `
		INSERT INTO group_lessons (group_id, lesson_id, assigned_by)
		VALUES ($1, $2, $3)
		ON CONFLICT (group_id, lesson_id) DO NOTHING
	`, groupID, lessonID, ownerID)
	return err
}

func (r *pgGroupRepository) UnassignLesson(ctx context.Context, groupID, ownerID, lessonID uuid.UUID) error {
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

	_, err = r.pool.Exec(ctx, `DELETE FROM group_lessons WHERE group_id = $1 AND lesson_id = $2`, groupID, lessonID)
	return err
}
