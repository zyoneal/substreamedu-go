ALTER TABLE learning_groups
    ADD COLUMN IF NOT EXISTS meeting_url TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS schedule_note TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS word_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES learning_groups(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL,
    title TEXT NOT NULL,
    source_lesson_id UUID REFERENCES lessons(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_word_sets_group_created
    ON word_sets(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS word_set_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    word_set_id UUID NOT NULL REFERENCES word_sets(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    translation TEXT NOT NULL DEFAULT '',
    context TEXT NOT NULL DEFAULT '',
    definition TEXT NOT NULL DEFAULT '',
    cefr VARCHAR(10) NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_word_set_items_set_pos
    ON word_set_items(word_set_id, position ASC);
