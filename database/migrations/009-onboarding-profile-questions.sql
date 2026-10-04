-- Additive migration: apply once to a selected existing schema. No existing data changes.
-- Example: mysql -u root dating_app < database/migrations/009-onboarding-profile-questions.sql
CREATE TABLE IF NOT EXISTS onboarding_progress (
    user_id BIGINT NOT NULL,
    current_step SMALLINT NOT NULL DEFAULT 1,
    completed BIT(1) NOT NULL DEFAULT b'0',
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_onboarding_progress PRIMARY KEY (user_id),
    CONSTRAINT fk_onboarding_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT chk_onboarding_step CHECK (current_step BETWEEN 1 AND 4)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS profile_prompt_answers (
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

INSERT IGNORE INTO schema_versions(version, description, applied_at)
VALUES (9, 'Resumable onboarding and profile personality answers', UTC_TIMESTAMP(6));
