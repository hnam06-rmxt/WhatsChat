ALTER TABLE conversation_members
    ADD COLUMN role VARCHAR(10) NOT NULL DEFAULT 'MEMBER'
        CHECK (role IN ('OWNER', 'ADMIN', 'MEMBER'));

-- Earlier groups did not record their creator. Assign the earliest membership.
WITH first_members AS (
    SELECT DISTINCT ON (m.conversation_id) m.conversation_id, m.user_id
    FROM conversation_members m
    JOIN conversations c ON c.id = m.conversation_id
    WHERE c.type = 'GROUP'
    ORDER BY m.conversation_id, m.joined_at, m.user_id
)
UPDATE conversation_members m SET role = 'OWNER'
FROM first_members f
WHERE m.conversation_id = f.conversation_id AND m.user_id = f.user_id;

CREATE UNIQUE INDEX idx_group_owner ON conversation_members (conversation_id) WHERE role = 'OWNER';

CREATE TABLE group_member_requests (
    conversation_id BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    requested_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (conversation_id, user_id)
);

ALTER TABLE messages
    ADD COLUMN file_name VARCHAR(255),
    ADD COLUMN file_size BIGINT;

CREATE TABLE message_files (
    message_id BIGINT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
    content BYTEA NOT NULL
);

ALTER TABLE conversations
    ADD COLUMN pinned_message_id BIGINT REFERENCES messages(id) ON DELETE SET NULL;

UPDATE conversation_members m
SET last_read_message_id = NULL
WHERE m.last_read_message_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM messages t WHERE t.id = m.last_read_message_id AND t.conversation_id = m.conversation_id);
