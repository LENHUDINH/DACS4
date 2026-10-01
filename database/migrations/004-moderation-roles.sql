-- Migration: content moderation and roles (added 2026-09-27).
-- Adds an account role for the admin review queue and moderation flags on messages.
-- Additive and safe to rerun.
--
-- Note: the flag column is `is_sensitive`, not `sensitive` — SENSITIVE is a reserved
-- word in MariaDB and Hibernate would emit it unquoted in generated SQL.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS role VARCHAR(16) NOT NULL DEFAULT 'USER';

ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS is_sensitive BIT(1) NOT NULL DEFAULT b'0',
    ADD COLUMN IF NOT EXISTS moderation_note VARCHAR(160) NULL;

INSERT IGNORE INTO schema_versions (version, description, applied_at)
VALUES (4, 'Content moderation flags and account roles', UTC_TIMESTAMP(6));
