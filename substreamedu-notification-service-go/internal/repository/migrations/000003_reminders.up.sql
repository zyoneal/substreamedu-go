CREATE TABLE telegram_reminders (
    chat_id bigint PRIMARY KEY REFERENCES telegram_users(chat_id) ON DELETE CASCADE,
    user_id uuid NOT NULL,
    reminder_at timestamptz NOT NULL,
    reminder jsonb NOT NULL
);
CREATE INDEX telegram_reminders_due ON telegram_reminders(reminder_at);
