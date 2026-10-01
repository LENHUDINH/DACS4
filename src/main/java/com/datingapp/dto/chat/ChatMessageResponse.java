package com.datingapp.dto.chat;

import com.datingapp.entity.enums.MessageType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ChatMessageResponse(Long id, Long matchId, Long senderId, UUID clientMessageId,
                                  MessageType messageType, String content,
                                  UUID mediaId, String mediaUrl, String mediaMimeType,
                                  Long mediaSizeBytes, Integer durationMs,
                                  BigDecimal latitude, BigDecimal longitude, String locationLabel,
                                  Instant createdAt, Instant seenAt, List<ReactionResponse> reactions,
                                  boolean sensitive, String moderationNote,
                                  ReplyPreview replyTo, Instant recalledAt, boolean pinned, long revision) {
    public record ReplyPreview(Long id, Long senderId, MessageType messageType, String excerpt, boolean recalled) {}
}
