package com.datingapp.dto.security;

import java.time.Instant;

public record SessionView(String sessionId, Instant lastRequest, boolean current) {
}
