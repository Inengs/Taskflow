-- One row per pair of users. The lower user id is always stored first, so a pair can never
-- have two conversations (A→B and B→A are the same row).
CREATE TABLE conversations (
    id               SERIAL PRIMARY KEY,
    user_low_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_high_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- "Read up to here": a message is unread for a user if its id is above their pointer.
    low_last_read_id  INTEGER NOT NULL DEFAULT 0,
    high_last_read_id INTEGER NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT conversations_ordered CHECK (user_low_id < user_high_id),
    CONSTRAINT conversations_pair_unique UNIQUE (user_low_id, user_high_id)
);

-- The unique constraint already serves "low = me" lookups; this serves "high = me".
CREATE INDEX conversations_high_idx ON conversations (user_high_id);

CREATE TABLE messages (
    id              SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body            TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT messages_body_length CHECK (char_length(body) BETWEEN 1 AND 5000)
);

-- Newest-first paging and "last message" lookups within one conversation.
CREATE INDEX messages_conversation_idx ON messages (conversation_id, id DESC);