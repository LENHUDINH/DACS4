package com.datingapp.websocket;

import java.time.Instant;

public record PresenceEvent(Long userId, boolean online, Instant occurredAt) {
}
