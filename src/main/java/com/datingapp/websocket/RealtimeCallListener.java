package com.datingapp.websocket;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class RealtimeCallListener {

    private final SimpMessagingTemplate messagingTemplate;

    public RealtimeCallListener(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void deliver(CallDeliveryEvent event) {
        messagingTemplate.convertAndSendToUser(event.recipientPrincipalName(), "/queue/calls", event.callEvent());
    }
}
