CREATE TABLE review_receipts (
    user_id uuid NOT NULL,
    review_id uuid NOT NULL,
    card_id bigint NOT NULL REFERENCES dictionary(id) ON DELETE CASCADE,
    expected_reviews integer NOT NULL CHECK (expected_reviews >= 0),
    rating text NOT NULL CHECK (rating IN ('forgot', 'remember')),
    response_time_ms integer NOT NULL CHECK (response_time_ms > 0),
    repeat_in_session boolean NOT NULL,
    PRIMARY KEY (user_id, review_id)
);
CREATE INDEX review_receipts_card_idx ON review_receipts(card_id);
