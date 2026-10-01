-- Migration: settings center (added 2026-09-27).
-- Adds privacy, discovery, and notification controls to user_preferences.
-- Additive and safe to rerun; existing rows get sensible defaults.

ALTER TABLE user_preferences
    ADD COLUMN IF NOT EXISTS gender_filter VARCHAR(10) NULL,
    ADD COLUMN IF NOT EXISTS only_with_photo BIT(1) NOT NULL DEFAULT b'0',
    ADD COLUMN IF NOT EXISTS hide_online_status BIT(1) NOT NULL DEFAULT b'0',
    ADD COLUMN IF NOT EXISTS hide_distance BIT(1) NOT NULL DEFAULT b'0',
    ADD COLUMN IF NOT EXISTS allow_stranger_messages BIT(1) NOT NULL DEFAULT b'1',
    ADD COLUMN IF NOT EXISTS notify_likes BIT(1) NOT NULL DEFAULT b'1',
    ADD COLUMN IF NOT EXISTS notify_matches BIT(1) NOT NULL DEFAULT b'1',
    ADD COLUMN IF NOT EXISTS notify_messages BIT(1) NOT NULL DEFAULT b'1',
    ADD COLUMN IF NOT EXISTS notify_calls BIT(1) NOT NULL DEFAULT b'1',
    ADD COLUMN IF NOT EXISTS profile_paused BIT(1) NOT NULL DEFAULT b'0';

INSERT IGNORE INTO schema_versions (version, description, applied_at)
VALUES (3, 'Settings center privacy and notification preferences', UTC_TIMESTAMP(6));
