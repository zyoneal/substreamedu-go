ALTER TABLE sse_user
    ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE analytics_events
    ADD COLUMN IF NOT EXISTS dedup_key VARCHAR(128),
    ADD COLUMN IF NOT EXISTS tz_offset_min SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_analytics_events_dedup_key
    ON analytics_events(dedup_key)
    WHERE dedup_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_analytics_events_user_event_created
    ON analytics_events(user_id, event_name, created_at)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sse_user_created_at_real
    ON sse_user(created_at)
    WHERE is_test = FALSE;
