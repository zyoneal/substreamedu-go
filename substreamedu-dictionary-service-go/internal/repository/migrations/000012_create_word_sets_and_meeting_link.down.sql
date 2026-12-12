DROP TABLE IF EXISTS word_set_items;
DROP TABLE IF EXISTS word_sets;

ALTER TABLE learning_groups
    DROP COLUMN IF EXISTS schedule_note,
    DROP COLUMN IF EXISTS meeting_url;
