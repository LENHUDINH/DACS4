package com.datingapp.websocket;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import java.util.Map;
@Component
public class MatchStateListener {
    private final SimpMessagingTemplate messaging;
    public MatchStateListener(SimpMessagingTemplate messaging) { this.messaging = messaging; }
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void changed(MatchStateChangedEvent event) {
        var payload = Map.of("matchId", event.matchId(), "status", event.status());
        for (Long userId : new Long[]{event.lowId(), event.highId()}) {
            messaging.convertAndSendToUser(userId.toString(), "/queue/matches", payload);
        }
    }
}
