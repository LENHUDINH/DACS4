package com.datingapp.websocket;

import com.datingapp.dto.chat.ChatMessageResponse;

/** Published after a reaction is added, changed, or removed so both sides refresh the bubble. */
public record ReactionEvent(String recipientPrincipalName, ChatMessageResponse message) {
}
