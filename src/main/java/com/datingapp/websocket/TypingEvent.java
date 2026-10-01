package com.datingapp.websocket;

public record TypingEvent(Long matchId, Long userId, boolean typing) {
}
