package com.datingapp.dto.chat;

import com.datingapp.entity.enums.MessageType;
import java.time.Instant;
import java.util.List;

/** Search previews never include attachments, location coordinates or sensitive content. */
public record ChatSearchResponse(List<Item> items, int page, int size, boolean hasNext) {
    public record Item(Long id, Long senderId, MessageType messageType, String excerpt, Instant createdAt) {}
}
