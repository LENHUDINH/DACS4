-- Migration: security audit trail (added 2026-09-27).
-- Records security-relevant actions so a user or admin can review what happened.
-- Additive and safe to rerun.

CREATE TABLE IF NOT EXISTS audit_events (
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

INSERT IGNORE INTO schema_versions (version, description, applied_at)
VALUES (5, 'Security audit trail', UTC_TIMESTAMP(6));
