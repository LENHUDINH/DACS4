-- Migration: email verification, password reset and TOTP two-factor (added 2026-09-27).
-- Tokens are stored as SHA-256 hashes so a database leak cannot be replayed.
-- Additive and safe to rerun.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS email_verified BIT(1) NOT NULL DEFAULT b'0',
    ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS totp_enabled BIT(1) NOT NULL DEFAULT b'0';

CREATE TABLE IF NOT EXISTS auth_tokens (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    purpose VARCHAR(20) NOT NULL,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    used_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_auth_tokens PRIMARY KEY (id),
    CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_auth_tokens_hash UNIQUE (token_hash),
    INDEX idx_auth_tokens_user (user_id, purpose)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS email_outbox (
    id BIGINT NOT NULL AUTO_INCREMENT,
    recipient VARCHAR(254) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_email_outbox PRIMARY KEY (id),
    INDEX idx_email_outbox_created (created_at)
) ENGINE=InnoDB;

INSERT IGNORE INTO schema_versions (version, description, applied_at)
VALUES (6, 'Email verification, password reset and TOTP two-factor', UTC_TIMESTAMP(6));
