package com.datingapp.dto.match;

import com.datingapp.entity.enums.MatchSource;
import com.datingapp.entity.enums.MatchStatus;

import java.time.Instant;

public record MatchResponse(Long id, Long otherUserId, MatchSource source,
                            MatchStatus status, Instant createdAt, Instant updatedAt) {
}
