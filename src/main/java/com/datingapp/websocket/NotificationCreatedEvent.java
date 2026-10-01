package com.datingapp.websocket;

import com.datingapp.dto.notification.NotificationResponse;

public record NotificationCreatedEvent(String recipientPrincipalName, NotificationResponse notification) {
}
