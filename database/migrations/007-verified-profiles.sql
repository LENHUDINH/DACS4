-- Migration: verified profiles (added 2026-09-27).
-- Adds a moderator-granted trust badge that is surfaced on profile cards.
-- Additive and safe to rerun.
--
-- Note: the column is `is_verified`, not `verified`, to stay clear of SQL keywords and
-- match the existing `is_sensitive` convention.

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS is_verified BIT(1) NOT NULL DEFAULT b'0',
    ADD COLUMN IF NOT EXISTS verified_at DATETIME(6) NULL;

INSERT IGNORE INTO schema_versions (version, description, applied_at)
VALUES (7, 'Verified profile badge', UTC_TIMESTAMP(6));
