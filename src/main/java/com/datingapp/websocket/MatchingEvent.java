package com.datingapp.websocket;

import com.datingapp.entity.enums.MatchingState;

import java.util.UUID;

public record MatchingEvent(UUID searchId, MatchingState state, Long matchId, Long otherUserId,
                            String message) {
}
