package com.datingapp.websocket;

public record CallDeliveryEvent(String recipientPrincipalName, CallEvent callEvent) {
}
