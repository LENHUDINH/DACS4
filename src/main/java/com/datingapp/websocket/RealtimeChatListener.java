package com.datingapp.websocket;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class RealtimeChatListener {

    private final SimpMessagingTemplate messagingTemplate;

    public RealtimeChatListener(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onMessageCreated(MessageCreatedEvent event) {
        messagingTemplate.convertAndSendToUser(event.recipientPrincipalName(), "/queue/chat", event.message());
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onMessageUpdated(MessageUpdatedEvent event) {
        messagingTemplate.convertAndSendToUser(event.recipientPrincipalName(), "/queue/chat-updated", event.message());
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onMessageSeen(MessageSeenEvent event) {
        messagingTemplate.convertAndSendToUser(event.recipientPrincipalName(), "/queue/chat-seen", event);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onReaction(ReactionEvent event) {
        messagingTemplate.convertAndSendToUser(event.recipientPrincipalName(), "/queue/chat-reaction", event.message());
    }
}
