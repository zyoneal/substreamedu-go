DROP INDEX IF EXISTS idx_sse_user_created_at_real;
DROP INDEX IF EXISTS idx_analytics_events_user_event_created;
DROP INDEX IF EXISTS idx_analytics_events_dedup_key;

ALTER TABLE analytics_events
    DROP COLUMN IF EXISTS is_test,
    DROP COLUMN IF EXISTS tz_offset_min,
    DROP COLUMN IF EXISTS dedup_key;

ALTER TABLE sse_user
    DROP COLUMN IF EXISTS is_test;
