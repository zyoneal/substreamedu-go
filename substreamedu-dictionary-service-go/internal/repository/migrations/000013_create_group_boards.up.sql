CREATE TABLE IF NOT EXISTS group_boards (
    group_id UUID PRIMARY KEY REFERENCES learning_groups(id) ON DELETE CASCADE,
    scene JSONB NOT NULL DEFAULT '{"elements":[],"appState":{},"files":{}}'::jsonb,
    version BIGINT NOT NULL DEFAULT 1,
    updated_by UUID NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
