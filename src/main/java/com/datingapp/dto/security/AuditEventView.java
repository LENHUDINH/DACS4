package com.datingapp.dto.security;

import java.time.Instant;

public record AuditEventView(Long id, String action, String detail, String ip, Instant createdAt) {
}
