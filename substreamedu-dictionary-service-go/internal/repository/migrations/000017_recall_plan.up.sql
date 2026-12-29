ALTER TABLE dictionary
    ADD COLUMN recognition_id bigint REFERENCES dictionary(id) ON DELETE SET NULL,
    ADD COLUMN first_success date;
-- Match legacy duplicates one to one within a source. Never join two meanings
-- from different books just because the spelling matches.
WITH numbered AS (
    SELECT id,user_id,resource_name,lower(highlighted_text) AS word,card_type,
           row_number() OVER (PARTITION BY user_id,resource_name,lower(highlighted_text),card_type ORDER BY id) AS n
    FROM dictionary WHERE card_type IN (0,1)
)
UPDATE dictionary d SET recognition_id=r.id
FROM numbered p JOIN numbered r USING(user_id,resource_name,word,n)
WHERE d.id=p.id AND p.card_type=1 AND r.card_type=0;
CREATE UNIQUE INDEX dictionary_reverse ON dictionary(recognition_id) WHERE recognition_id IS NOT NULL;

ALTER TABLE review_receipts ADD COLUMN learning_due timestamp;
UPDATE review_receipts r SET learning_due=d.learning_due
FROM dictionary d WHERE d.id=r.card_id AND d.user_id=r.user_id
AND r.repeat_in_session AND d.total_reviews=r.expected_reviews+1;

-- Historical logs have no reliable delayed-attempt or modality marker.
ALTER TABLE review_log
    ADD COLUMN direction smallint,
    ADD COLUMN study_day date,
    ADD COLUMN predicted_recall double precision,
    ADD COLUMN interval_scale double precision,
    ADD COLUMN checkpoint smallint;
CREATE INDEX review_log_delayed ON review_log(user_id,direction,reviewed_at DESC)
    WHERE predicted_recall IS NOT NULL;
CREATE INDEX review_log_daily ON review_log(user_id,study_day);
