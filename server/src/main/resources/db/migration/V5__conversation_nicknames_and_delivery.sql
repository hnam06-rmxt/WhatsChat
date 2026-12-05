ALTER TABLE conversation_members
    ADD COLUMN peer_nickname VARCHAR(100),
    ADD COLUMN last_delivered_message_id BIGINT;

UPDATE conversation_members
SET last_delivered_message_id = last_read_message_id
WHERE last_read_message_id IS NOT NULL;
