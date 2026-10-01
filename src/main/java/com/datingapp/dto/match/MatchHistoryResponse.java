package com.datingapp.dto.match;
import com.datingapp.entity.enums.MatchSource;
import com.datingapp.entity.enums.MatchStatus;
import java.time.Instant;
public record MatchHistoryResponse(Long id, Long otherUserId, MatchSource source, MatchStatus status,
        Instant createdAt, Instant updatedAt, Instant endedAt, boolean endedByMe,
        boolean canViewProfile, boolean canUndo, Instant undoUntil, String undoReason) { }
