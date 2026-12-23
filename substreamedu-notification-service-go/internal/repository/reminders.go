package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type Schedule struct {
	Clock      string
	Zone       string
	Mode       string
	Token      string
	Snoozed    bool
	Retries    int
	Cards      []int64
	Assignment string
}
type Reminder struct {
	Chat     int64
	User     uuid.UUID
	At       time.Time
	Schedule Schedule
}

type ReminderStore interface {
	Preference(context.Context, int64, uuid.UUID) (*Reminder, error)
	SetReminder(context.Context, Reminder, string) (bool, error)
	DueReminders(context.Context) ([]Reminder, error)
}

func (r *telegramUserRepository) Preference(ctx context.Context, chat int64, user uuid.UUID) (*Reminder, error) {
	var rem Reminder
	err := r.pool.QueryRow(ctx, `SELECT chat_id,user_id,reminder_at,reminder FROM telegram_reminders JOIN telegram_users USING(chat_id,user_id)
 WHERE chat_id=$1 AND user_id=$2 AND is_active`, chat, user).Scan(&rem.Chat, &rem.User, &rem.At, &rem.Schedule)
	if err == pgx.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &rem, nil
}

// Empty expected is reserved for an explicit user configuration command.
// Scheduled work and buttons must match the last stored revision.
func (r *telegramUserRepository) SetReminder(ctx context.Context, rem Reminder, expected string) (bool, error) {
	if rem.Chat <= 0 {
		return false, nil
	}
	if expected != "" && !rem.At.IsZero() {
		tag, err := r.pool.Exec(ctx, `UPDATE telegram_reminders r SET reminder_at=$3,reminder=$4
        FROM telegram_users u WHERE r.chat_id=$1 AND r.user_id=$2 AND r.reminder->>'Token'=$5
        AND u.chat_id=r.chat_id AND u.user_id=r.user_id AND u.is_active`, rem.Chat, rem.User, rem.At, rem.Schedule, expected)
		return tag.RowsAffected() == 1, err
	}
	if rem.At.IsZero() {
		var ok bool
		err := r.pool.QueryRow(ctx, `WITH linked AS (
          SELECT chat_id,user_id FROM telegram_users WHERE chat_id=$1 AND user_id=$2 AND is_active FOR UPDATE
        ), removed AS (
          DELETE FROM telegram_reminders r USING linked l WHERE r.chat_id=l.chat_id AND r.user_id=l.user_id
          AND ($3='' OR r.reminder->>'Token'=$3) RETURNING r.chat_id
        ) SELECT EXISTS(SELECT FROM removed) OR ($3='' AND EXISTS(SELECT FROM linked))`, rem.Chat, rem.User, expected).Scan(&ok)
		return ok, err
	}
	tag, err := r.pool.Exec(ctx, `INSERT INTO telegram_reminders(chat_id,user_id,reminder_at,reminder)
    SELECT chat_id,user_id,$3,$4 FROM telegram_users WHERE chat_id=$1 AND user_id=$2 AND is_active FOR UPDATE
    ON CONFLICT(chat_id) DO UPDATE SET user_id=EXCLUDED.user_id,reminder_at=EXCLUDED.reminder_at,reminder=EXCLUDED.reminder`, rem.Chat, rem.User, rem.At, rem.Schedule)
	return tag.RowsAffected() == 1, err
}

func (r *telegramUserRepository) DueReminders(ctx context.Context) ([]Reminder, error) {
	rows, err := r.pool.Query(ctx, `SELECT chat_id,user_id,reminder_at,reminder FROM telegram_reminders JOIN telegram_users USING(chat_id,user_id)
 WHERE is_active AND chat_id>0 AND reminder_at<=now() ORDER BY reminder_at LIMIT 50`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Reminder])
}
