-- Run against the selected existing database (mysql dating_app < this-file).
-- Additive and safe to rerun; old match/message records remain untouched.
CREATE TABLE IF NOT EXISTS match_activities (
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

INSERT IGNORE INTO schema_versions (version, description, applied_at)
VALUES (2, 'Match cancellation and restoration history', UTC_TIMESTAMP(6));
