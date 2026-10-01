-- Migration: chat emoji reactions (added 2026-09-27).
-- Applies to an existing database created before message reactions existed.
-- Safe to run once per database; it does not touch other tables.

CREATE TABLE IF NOT EXISTS message_reactions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    message_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    emoji VARCHAR(16) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_message_reactions PRIMARY KEY (id),
    CONSTRAINT fk_message_reactions_message FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE,
    CONSTRAINT fk_message_reactions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_message_reactions UNIQUE (message_id, user_id),
    INDEX idx_message_reactions_message (message_id)
) ENGINE=InnoDB;
