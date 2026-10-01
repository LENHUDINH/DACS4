package com.datingapp.dto.moderation;

import java.time.Instant;

public record SensitiveMessageView(Long id, Long matchId, Long senderId, String content,
                                   String moderationNote, Instant createdAt) {
}
