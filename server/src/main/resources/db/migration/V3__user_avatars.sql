ALTER TABLE users ADD COLUMN avatar_version VARCHAR(36);

CREATE TABLE user_avatars (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    content BYTEA NOT NULL
);
