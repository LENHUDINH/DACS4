package com.datingapp.websocket;

import com.datingapp.dto.chat.ChatMessageResponse;

public record MessageUpdatedEvent(String recipientPrincipalName, ChatMessageResponse message) {}
