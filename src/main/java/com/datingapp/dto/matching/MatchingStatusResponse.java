package com.datingapp.dto.matching;

import com.datingapp.entity.enums.MatchingState;

import java.util.UUID;

public record MatchingStatusResponse(UUID searchId, MatchingState state, Long matchId,
                                     Long otherUserId, String message) {
}
