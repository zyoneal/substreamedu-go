ALTER TABLE review_log DROP COLUMN direction, DROP COLUMN study_day,
    DROP COLUMN predicted_recall, DROP COLUMN interval_scale, DROP COLUMN checkpoint;
ALTER TABLE review_receipts DROP COLUMN learning_due;
ALTER TABLE dictionary DROP COLUMN recognition_id, DROP COLUMN first_success;
