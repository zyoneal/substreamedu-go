CREATE TABLE IF NOT EXISTS learning_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL,
    owner_email VARCHAR(255) NOT NULL DEFAULT '',
    name VARCHAR(120) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    target_level VARCHAR(16) NOT NULL DEFAULT 'B1',
    invite_code VARCHAR(16) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_groups_owner_created
    ON learning_groups(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS group_members (
    group_id UUID NOT NULL REFERENCES learning_groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    user_email VARCHAR(255) NOT NULL DEFAULT '',
    role VARCHAR(16) NOT NULL DEFAULT 'student',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_user_joined
    ON group_members(user_id, joined_at DESC);

CREATE TABLE IF NOT EXISTS group_lessons (
    group_id UUID NOT NULL REFERENCES learning_groups(id) ON DELETE CASCADE,
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    assigned_by UUID NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (group_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_group_lessons_group_assigned
    ON group_lessons(group_id, assigned_at DESC);
