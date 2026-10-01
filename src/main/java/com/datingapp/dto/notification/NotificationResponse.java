package com.datingapp.dto.notification;

import com.datingapp.entity.enums.NotificationType;

import java.time.Instant;

public record NotificationResponse(Long id, Long actorId, NotificationType notificationType,
                                   Long matchId, Long messageId, Long callId, String eventKey,
                                   Instant createdAt, Instant readAt) {
}
