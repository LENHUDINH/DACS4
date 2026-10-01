package com.datingapp.websocket;

public record MessageSeenEvent(String recipientPrincipalName, Long matchId, Long messageId) {
}
