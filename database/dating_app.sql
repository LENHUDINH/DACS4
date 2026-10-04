-- Dating App schema snapshot v1.
-- Import this file only into a new/empty dating_app database via phpMyAdmin.
-- The application uses Hibernate validate and never executes this file automatically.

CREATE DATABASE IF NOT EXISTS dating_app
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE dating_app;

CREATE TABLE users (
    id BIGINT NOT NULL AUTO_INCREMENT,
    email VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    role VARCHAR(16) NOT NULL DEFAULT 'USER',
    email_verified BIT(1) NOT NULL DEFAULT b'0',
    totp_secret VARCHAR(64) NULL,
    totp_enabled BIT(1) NOT NULL DEFAULT b'0',
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    last_seen_at DATETIME(6) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT pk_users PRIMARY KEY (id),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_status CHECK (status IN ('ACTIVE', 'DISABLED'))
) ENGINE=InnoDB;

CREATE TABLE profiles (
    user_id BIGINT NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    birthday DATE NOT NULL,
    gender VARCHAR(10) NOT NULL,
    looking_for VARCHAR(10) NOT NULL,
    height_cm SMALLINT NULL,
    weight_kg DECIMAL(5,2) NULL,
    hometown VARCHAR(120) NULL,
    current_city VARCHAR(120) NOT NULL,
    latitude DECIMAL(9,6) NULL,
    longitude DECIMAL(9,6) NULL,
    location_source VARCHAR(20) NULL,
    location_updated_at DATETIME(6) NULL,
    bio VARCHAR(1000) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    is_verified BIT(1) NOT NULL DEFAULT b'0',
    verified_at DATETIME(6) NULL,
    CONSTRAINT pk_profiles PRIMARY KEY (user_id),
    CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT chk_profiles_gender CHECK (gender IN ('MALE', 'FEMALE', 'OTHER')),
    CONSTRAINT chk_profiles_looking_for CHECK (looking_for IN ('MALE', 'FEMALE', 'OTHER', 'ANY')),
    CONSTRAINT chk_profiles_height CHECK (height_cm IS NULL OR height_cm BETWEEN 50 AND 300),
    CONSTRAINT chk_profiles_weight CHECK (weight_kg IS NULL OR weight_kg BETWEEN 10.00 AND 500.00),
    CONSTRAINT chk_profiles_latitude CHECK (latitude IS NULL OR latitude BETWEEN -90.000000 AND 90.000000),
    CONSTRAINT chk_profiles_longitude CHECK (longitude IS NULL OR longitude BETWEEN -180.000000 AND 180.000000),
    CONSTRAINT chk_profiles_location_pair CHECK (
        (latitude IS NULL AND longitude IS NULL AND location_source IS NULL AND location_updated_at IS NULL)
        OR
        (latitude IS NOT NULL AND longitude IS NOT NULL AND location_source IN ('CITY_CENTER', 'GEOLOCATION') AND location_updated_at IS NOT NULL)
    ),
    CONSTRAINT chk_profiles_location_source CHECK (location_source IS NULL OR location_source IN ('CITY_CENTER', 'GEOLOCATION')),
    INDEX idx_profiles_gender_birthday (gender, birthday, user_id),
    INDEX idx_profiles_city (current_city, user_id)
) ENGINE=InnoDB;

CREATE TABLE onboarding_progress (
    user_id BIGINT NOT NULL,
    current_step SMALLINT NOT NULL DEFAULT 1,
    completed BIT(1) NOT NULL DEFAULT b'0',
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_onboarding_progress PRIMARY KEY (user_id),
    CONSTRAINT fk_onboarding_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT chk_onboarding_step CHECK (current_step BETWEEN 1 AND 4)
) ENGINE=InnoDB;

CREATE TABLE profile_prompt_answers (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    question_key VARCHAR(40) NOT NULL,
    answer VARCHAR(180) NOT NULL,
    sort_order SMALLINT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_profile_prompt_answers PRIMARY KEY (id),
    CONSTRAINT uq_profile_prompt UNIQUE (user_id, question_key),
    CONSTRAINT fk_profile_prompt_profile FOREIGN KEY (user_id) REFERENCES profiles (user_id) ON DELETE CASCADE,
    CONSTRAINT chk_profile_prompt_order CHECK (sort_order BETWEEN 0 AND 2)
) ENGINE=InnoDB;

CREATE TABLE user_preferences (
    user_id BIGINT NOT NULL,
    min_age SMALLINT NOT NULL DEFAULT 18,
    max_age SMALLINT NOT NULL DEFAULT 99,
    max_distance_km SMALLINT NULL,
    city_filter VARCHAR(120) NULL,
    gender_filter VARCHAR(10) NULL,
    only_with_photo BIT(1) NOT NULL DEFAULT b'0',
    hide_online_status BIT(1) NOT NULL DEFAULT b'0',
    hide_distance BIT(1) NOT NULL DEFAULT b'0',
    allow_stranger_messages BIT(1) NOT NULL DEFAULT b'1',
    notify_likes BIT(1) NOT NULL DEFAULT b'1',
    notify_matches BIT(1) NOT NULL DEFAULT b'1',
    notify_messages BIT(1) NOT NULL DEFAULT b'1',
    notify_calls BIT(1) NOT NULL DEFAULT b'1',
    profile_paused BIT(1) NOT NULL DEFAULT b'0',
    blocked_keywords VARCHAR(1000) NULL,
    updated_at DATETIME(6) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT pk_user_preferences PRIMARY KEY (user_id),
    CONSTRAINT fk_user_preferences_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT chk_preferences_age CHECK (min_age BETWEEN 18 AND 120 AND max_age BETWEEN 18 AND 120 AND min_age <= max_age),
    CONSTRAINT chk_preferences_distance CHECK (max_distance_km IS NULL OR max_distance_km IN (5, 10, 20, 50, 100))
) ENGINE=InnoDB;

CREATE TABLE interests (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(60) NOT NULL,
    CONSTRAINT pk_interests PRIMARY KEY (id),
    CONSTRAINT uq_interests_name UNIQUE (name)
) ENGINE=InnoDB;

CREATE TABLE user_interests (
    user_id BIGINT NOT NULL,
    interest_id BIGINT NOT NULL,
    CONSTRAINT pk_user_interests PRIMARY KEY (user_id, interest_id),
    CONSTRAINT fk_user_interests_profile FOREIGN KEY (user_id) REFERENCES profiles (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_user_interests_interest FOREIGN KEY (interest_id) REFERENCES interests (id) ON DELETE RESTRICT,
    INDEX idx_user_interests_interest (interest_id, user_id)
) ENGINE=InnoDB;

CREATE TABLE media_files (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    owner_id BIGINT NOT NULL,
    purpose VARCHAR(20) NOT NULL,
    storage_key VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    size_bytes BIGINT NOT NULL,
    original_name VARCHAR(255) NULL,
    duration_ms INT NULL,
    state VARCHAR(16) NOT NULL DEFAULT 'READY',
    created_at DATETIME(6) NOT NULL,
    expires_at DATETIME(6) NULL,
    CONSTRAINT pk_media_files PRIMARY KEY (id),
    CONSTRAINT fk_media_files_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT uq_media_files_storage_key UNIQUE (storage_key),
    CONSTRAINT chk_media_files_purpose CHECK (purpose IN ('PROFILE_IMAGE', 'CHAT_IMAGE', 'CHAT_VOICE')),
    CONSTRAINT chk_media_files_size CHECK (size_bytes > 0),
    CONSTRAINT chk_media_files_duration CHECK (duration_ms IS NULL OR duration_ms >= 0),
    CONSTRAINT chk_media_files_state CHECK (state IN ('READY', 'ATTACHED', 'DELETING')),
    INDEX idx_media_files_owner_created (owner_id, created_at),
    INDEX idx_media_files_state_expiry (state, expires_at)
) ENGINE=InnoDB;

CREATE TABLE profile_images (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    media_file_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    sort_order SMALLINT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_profile_images PRIMARY KEY (id),
    CONSTRAINT fk_profile_images_profile FOREIGN KEY (user_id) REFERENCES profiles (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_profile_images_media FOREIGN KEY (media_file_id) REFERENCES media_files (id) ON DELETE RESTRICT,
    CONSTRAINT uq_profile_images_media UNIQUE (media_file_id),
    CONSTRAINT uq_profile_images_order UNIQUE (user_id, sort_order),
    CONSTRAINT chk_profile_images_order CHECK (sort_order BETWEEN 0 AND 6)
) ENGINE=InnoDB;

CREATE TABLE likes (
    id BIGINT NOT NULL AUTO_INCREMENT,
    liker_id BIGINT NOT NULL,
    liked_id BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_likes PRIMARY KEY (id),
    CONSTRAINT fk_likes_liker FOREIGN KEY (liker_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_likes_liked FOREIGN KEY (liked_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT uq_likes_direction UNIQUE (liker_id, liked_id),
    CONSTRAINT chk_likes_not_self CHECK (liker_id <> liked_id),
    INDEX idx_likes_received (liked_id, created_at, id)
) ENGINE=InnoDB;

CREATE TABLE matches (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_low_id BIGINT NOT NULL,
    user_high_id BIGINT NOT NULL,
    source VARCHAR(16) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    ended_at DATETIME(6) NULL,
    ended_by BIGINT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT pk_matches PRIMARY KEY (id),
    CONSTRAINT fk_matches_user_low FOREIGN KEY (user_low_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_matches_user_high FOREIGN KEY (user_high_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_matches_ended_by FOREIGN KEY (ended_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT uq_matches_pair UNIQUE (user_low_id, user_high_id),
    CONSTRAINT chk_matches_pair CHECK (user_low_id < user_high_id),
    CONSTRAINT chk_matches_source CHECK (source IN ('MUTUAL_LIKE', 'RANDOM')),
    CONSTRAINT chk_matches_status CHECK (status IN ('ACTIVE', 'UNMATCHED', 'BLOCKED')),
    CONSTRAINT chk_matches_end_state CHECK ((status = 'ACTIVE' AND ended_at IS NULL) OR (status <> 'ACTIVE' AND ended_at IS NOT NULL)),
    CONSTRAINT chk_matches_ended_by CHECK (ended_by IS NULL OR ended_by = user_low_id OR ended_by = user_high_id),
    INDEX idx_matches_low_status (user_low_id, status, updated_at, id),
    INDEX idx_matches_high_status (user_high_id, status, updated_at, id),
    INDEX idx_matches_ended_by (ended_by)
) ENGINE=InnoDB;

CREATE TABLE match_activities (
    id BIGINT NOT NULL AUTO_INCREMENT,
    match_id BIGINT NOT NULL,
    actor_id BIGINT NOT NULL,
    kind VARCHAR(16) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_match_activities PRIMARY KEY (id),
    CONSTRAINT fk_match_activities_match FOREIGN KEY (match_id) REFERENCES matches (id) ON DELETE RESTRICT,
    CONSTRAINT fk_match_activities_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT chk_match_activities_kind CHECK (kind IN ('UNMATCHED', 'RESTORED', 'BLOCKED', 'UNDO_REVOKED')),
    INDEX idx_match_activities_timeline (match_id, id)
) ENGINE=InnoDB;

CREATE TABLE messages (
    id BIGINT NOT NULL AUTO_INCREMENT,
    match_id BIGINT NOT NULL,
    sender_id BIGINT NULL,
    client_message_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    message_type VARCHAR(16) NOT NULL,
    content TEXT NULL,
    media_file_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    latitude DECIMAL(9,6) NULL,
    longitude DECIMAL(9,6) NULL,
    location_label VARCHAR(120) NULL,
    created_at DATETIME(6) NOT NULL,
    seen_at DATETIME(6) NULL,
    is_sensitive BIT(1) NOT NULL DEFAULT b'0',
    moderation_note VARCHAR(160) NULL,
    reply_to_id BIGINT NULL,
    recalled_at DATETIME(6) NULL,
    is_pinned BIT(1) NOT NULL DEFAULT b'0',
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT pk_messages PRIMARY KEY (id),
    CONSTRAINT fk_messages_match FOREIGN KEY (match_id) REFERENCES matches (id) ON DELETE RESTRICT,
    CONSTRAINT fk_messages_reply FOREIGN KEY (reply_to_id) REFERENCES messages (id) ON DELETE RESTRICT,
    CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_messages_media FOREIGN KEY (media_file_id) REFERENCES media_files (id) ON DELETE RESTRICT,
    CONSTRAINT uq_messages_retry UNIQUE (sender_id, client_message_id),
    CONSTRAINT uq_messages_media UNIQUE (media_file_id),
    CONSTRAINT chk_messages_type CHECK (message_type IN ('TEXT', 'IMAGE', 'VOICE', 'LOCATION', 'SYSTEM')),
    CONSTRAINT chk_messages_location_latitude CHECK (latitude IS NULL OR latitude BETWEEN -90.000000 AND 90.000000),
    CONSTRAINT chk_messages_location_longitude CHECK (longitude IS NULL OR longitude BETWEEN -180.000000 AND 180.000000),
    CONSTRAINT chk_messages_payload CHECK (
        (message_type = 'TEXT' AND sender_id IS NOT NULL AND client_message_id IS NOT NULL AND content IS NOT NULL AND media_file_id IS NULL AND latitude IS NULL AND longitude IS NULL AND location_label IS NULL)
        OR
        (message_type IN ('IMAGE', 'VOICE') AND sender_id IS NOT NULL AND client_message_id IS NOT NULL AND content IS NULL AND media_file_id IS NOT NULL AND latitude IS NULL AND longitude IS NULL AND location_label IS NULL)
        OR
        (message_type = 'LOCATION' AND sender_id IS NOT NULL AND client_message_id IS NOT NULL AND content IS NULL AND media_file_id IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL)
        OR
        (message_type = 'SYSTEM' AND sender_id IS NULL AND client_message_id IS NULL AND content IS NOT NULL AND media_file_id IS NULL AND latitude IS NULL AND longitude IS NULL AND location_label IS NULL)
    ),
    CONSTRAINT chk_messages_content_length CHECK (content IS NULL OR CHAR_LENGTH(content) <= 4000),
    INDEX idx_messages_match_id (match_id, id),
    INDEX idx_messages_seen (match_id, seen_at, id)
) ENGINE=InnoDB;

CREATE TABLE message_reactions (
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

CREATE TABLE calls (
    id BIGINT NOT NULL AUTO_INCREMENT,
    match_id BIGINT NOT NULL,
    caller_id BIGINT NOT NULL,
    callee_id BIGINT NOT NULL,
    client_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    call_type VARCHAR(10) NOT NULL,
    status VARCHAR(16) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    accepted_at DATETIME(6) NULL,
    connected_at DATETIME(6) NULL,
    ended_at DATETIME(6) NULL,
    end_reason VARCHAR(40) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT pk_calls PRIMARY KEY (id),
    CONSTRAINT fk_calls_match FOREIGN KEY (match_id) REFERENCES matches (id) ON DELETE RESTRICT,
    CONSTRAINT fk_calls_caller FOREIGN KEY (caller_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_calls_callee FOREIGN KEY (callee_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT uq_calls_request UNIQUE (caller_id, client_request_id),
    CONSTRAINT chk_calls_participants CHECK (caller_id <> callee_id),
    CONSTRAINT chk_calls_type CHECK (call_type IN ('VOICE', 'VIDEO')),
    CONSTRAINT chk_calls_status CHECK (status IN ('RINGING', 'CONNECTING', 'ACTIVE', 'REJECTED', 'CANCELLED', 'MISSED', 'ENDED', 'FAILED')),
    CONSTRAINT chk_calls_accept_time CHECK (accepted_at IS NULL OR accepted_at >= created_at),
    CONSTRAINT chk_calls_connect_time CHECK (connected_at IS NULL OR (accepted_at IS NOT NULL AND connected_at >= accepted_at)),
    CONSTRAINT chk_calls_end_time CHECK (ended_at IS NULL OR ended_at >= created_at),
    INDEX idx_calls_caller_status (caller_id, status),
    INDEX idx_calls_callee_status (callee_id, status),
    INDEX idx_calls_match_created (match_id, created_at, id)
) ENGINE=InnoDB;

CREATE TABLE notifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    actor_id BIGINT NULL,
    notification_type VARCHAR(24) NOT NULL,
    match_id BIGINT NULL,
    message_id BIGINT NULL,
    call_id BIGINT NULL,
    event_key VARCHAR(100) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    read_at DATETIME(6) NULL,
    CONSTRAINT pk_notifications PRIMARY KEY (id),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_notifications_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_notifications_match FOREIGN KEY (match_id) REFERENCES matches (id) ON DELETE RESTRICT,
    CONSTRAINT fk_notifications_message FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE RESTRICT,
    CONSTRAINT fk_notifications_call FOREIGN KEY (call_id) REFERENCES calls (id) ON DELETE RESTRICT,
    CONSTRAINT uq_notifications_event UNIQUE (user_id, event_key),
    CONSTRAINT chk_notifications_type CHECK (notification_type IN ('LIKE_RECEIVED', 'MATCH_FOUND', 'NEW_MESSAGE', 'INCOMING_CALL', 'CALL_REJECTED')),
    INDEX idx_notifications_user_read (user_id, read_at, id),
    INDEX idx_notifications_actor (actor_id),
    INDEX idx_notifications_match (match_id),
    INDEX idx_notifications_message (message_id),
    INDEX idx_notifications_call (call_id)
) ENGINE=InnoDB;

CREATE TABLE blocks (
    id BIGINT NOT NULL AUTO_INCREMENT,
    blocker_id BIGINT NOT NULL,
    blocked_id BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_blocks PRIMARY KEY (id),
    CONSTRAINT fk_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT uq_blocks_direction UNIQUE (blocker_id, blocked_id),
    CONSTRAINT chk_blocks_not_self CHECK (blocker_id <> blocked_id),
    INDEX idx_blocks_blocked (blocked_id, blocker_id)
) ENGINE=InnoDB;

CREATE TABLE reports (
    id BIGINT NOT NULL AUTO_INCREMENT,
    reporter_id BIGINT NOT NULL,
    reported_id BIGINT NOT NULL,
    client_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    reason VARCHAR(24) NOT NULL,
    details VARCHAR(1000) NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN',
    created_at DATETIME(6) NOT NULL,
    reviewed_at DATETIME(6) NULL,
    CONSTRAINT pk_reports PRIMARY KEY (id),
    CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_reports_reported FOREIGN KEY (reported_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT uq_reports_request UNIQUE (reporter_id, client_request_id),
    CONSTRAINT chk_reports_not_self CHECK (reporter_id <> reported_id),
    CONSTRAINT chk_reports_reason CHECK (reason IN ('HARASSMENT', 'SPAM', 'FAKE_PROFILE', 'INAPPROPRIATE_CONTENT', 'OTHER')),
    CONSTRAINT chk_reports_status CHECK (status IN ('OPEN', 'REVIEWED', 'RESOLVED', 'DISMISSED')),
    CONSTRAINT chk_reports_review_time CHECK ((status = 'OPEN' AND reviewed_at IS NULL) OR (status <> 'OPEN' AND reviewed_at IS NOT NULL)),
    INDEX idx_reports_reported (reported_id, created_at, id),
    INDEX idx_reports_status (status, created_at, id)
) ENGINE=InnoDB;

CREATE TABLE audit_events (
    id BIGINT NOT NULL AUTO_INCREMENT,
    actor_id BIGINT NULL,
    action VARCHAR(40) NOT NULL,
    detail VARCHAR(200) NULL,
    ip VARCHAR(64) NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_audit_events PRIMARY KEY (id),
    CONSTRAINT fk_audit_events_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_audit_events_created (created_at),
    INDEX idx_audit_events_actor (actor_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE auth_tokens (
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

CREATE TABLE email_outbox (
    id BIGINT NOT NULL AUTO_INCREMENT,
    recipient VARCHAR(254) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_email_outbox PRIMARY KEY (id),
    INDEX idx_email_outbox_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE schema_versions (
    version INT NOT NULL,
    description VARCHAR(200) NOT NULL,
    applied_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_schema_versions PRIMARY KEY (version)
) ENGINE=InnoDB;

INSERT INTO schema_versions (version, description, applied_at)
VALUES (1, 'Initial dating_app schema snapshot', UTC_TIMESTAMP(6));

INSERT INTO schema_versions (version, description, applied_at)
VALUES (2, 'Match cancellation and restoration history', UTC_TIMESTAMP(6));

INSERT INTO schema_versions (version, description, applied_at)
VALUES (8, 'Chat reply, recall, pin and personal blocked keywords', UTC_TIMESTAMP(6));

INSERT INTO schema_versions (version, description, applied_at)
VALUES (9, 'Resumable onboarding and profile personality answers', UTC_TIMESTAMP(6));
