package com.datingapp.dto.chat;

import java.util.UUID;

public record ChatSendRequest(Long matchId, UUID clientMessageId, String content, Long replyToId) {
    public ChatSendRequest(Long matchId, UUID clientMessageId, String content) {
        this(matchId, clientMessageId, content, null);
    }
}
