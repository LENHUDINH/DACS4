-- Apply to the existing database before deploying the new application.
-- Additive MariaDB migration. No existing messages/preferences are deleted.
ALTER TABLE user_preferences
    ADD COLUMN IF NOT EXISTS blocked_keywords VARCHAR(1000) NULL;
ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS reply_to_id BIGINT NULL,
    ADD COLUMN IF NOT EXISTS recalled_at DATETIME(6) NULL,
    ADD COLUMN IF NOT EXISTS is_pinned BIT(1) NOT NULL DEFAULT b'0',
    ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;

-- Use a metadata guard so the FK can be added safely on reruns.
SET @reply_fk_sql = IF(
    EXISTS(SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
        WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'messages' AND CONSTRAINT_NAME = 'fk_messages_reply'),
    'SELECT 1',
    'ALTER TABLE messages ADD CONSTRAINT fk_messages_reply FOREIGN KEY (reply_to_id) REFERENCES messages(id) ON DELETE RESTRICT');
PREPARE reply_fk_statement FROM @reply_fk_sql;
EXECUTE reply_fk_statement;
DEALLOCATE PREPARE reply_fk_statement;

INSERT IGNORE INTO schema_versions(version, description, applied_at)
VALUES (8, 'Chat reply, recall, pin and personal blocked keywords', UTC_TIMESTAMP(6));
