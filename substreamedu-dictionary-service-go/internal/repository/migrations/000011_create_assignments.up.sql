CREATE TABLE IF NOT EXISTS assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES learning_groups(id) ON DELETE CASCADE,
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    created_by UUID NOT NULL,
    title TEXT NOT NULL,
    instructions TEXT NOT NULL DEFAULT '',
    due_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assignments_group_due
    ON assignments(group_id, due_at NULLS LAST, created_at DESC);

CREATE TABLE IF NOT EXISTS assignment_attempts (
    assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'opened',
    score INTEGER,
    max_score INTEGER,
    answers JSONB NOT NULL DEFAULT '{}'::jsonb,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    PRIMARY KEY (assignment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_assignment_attempts_user_status
    ON assignment_attempts(user_id, status);

-- Backfill any existing group_lessons into assignments (expand -> migrate)
INSERT INTO assignments (group_id, lesson_id, created_by, title, created_at, updated_at)
SELECT gl.group_id, gl.lesson_id, gl.assigned_by, l.title, gl.assigned_at, gl.assigned_at
FROM group_lessons gl
INNER JOIN lessons l ON l.id = gl.lesson_id
WHERE NOT EXISTS (
    SELECT 1 FROM assignments a
    WHERE a.group_id = gl.group_id AND a.lesson_id = gl.lesson_id
);
