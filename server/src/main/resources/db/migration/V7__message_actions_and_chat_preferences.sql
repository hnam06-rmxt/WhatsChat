ALTER TABLE messages
    ADD COLUMN recalled_at TIMESTAMPTZ,
    ADD COLUMN edit_version BIGINT NOT NULL DEFAULT 0;

ALTER TABLE conversation_members
    ADD COLUMN pinned_at TIMESTAMPTZ,
    ADD COLUMN cleared_through_message_id BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN chat_hidden BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE hidden_messages (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id BIGINT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, message_id)
);
CREATE INDEX hidden_messages_message_idx ON hidden_messages (message_id);

CREATE TABLE message_reactions (
    message_id BIGINT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    emoji VARCHAR(12) NOT NULL CHECK (emoji IN ('LIKE', 'LOVE', 'LAUGH', 'WOW', 'SAD', 'ANGRY')),
    PRIMARY KEY (message_id, user_id)
);
