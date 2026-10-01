package com.datingapp.dto.safety;

import java.time.Instant;

public record BlockResponse(Long blockedUserId, Instant createdAt) {
}
