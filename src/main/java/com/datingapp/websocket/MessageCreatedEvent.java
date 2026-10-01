package com.datingapp.websocket;

import com.datingapp.dto.chat.ChatMessageResponse;

public record MessageCreatedEvent(String recipientPrincipalName, ChatMessageResponse message) {
}
