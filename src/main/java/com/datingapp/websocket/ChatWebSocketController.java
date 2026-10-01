package com.datingapp.websocket;

import com.datingapp.dto.chat.ChatSeenRequest;
import com.datingapp.dto.chat.ChatLocationRequest;
import com.datingapp.dto.chat.ChatSendRequest;
import com.datingapp.dto.chat.ChatTypingRequest;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.ChatService;
import com.datingapp.service.InteractionPolicy;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;

@Controller
public class ChatWebSocketController {

    private final ChatService chatService;
    private final InteractionPolicy interactionPolicy;
    private final SimpMessagingTemplate messagingTemplate;

    public ChatWebSocketController(ChatService chatService,
                                   InteractionPolicy interactionPolicy,
                                   SimpMessagingTemplate messagingTemplate) {
        this.chatService = chatService;
        this.interactionPolicy = interactionPolicy;
        this.messagingTemplate = messagingTemplate;
    }

    @MessageMapping("chat.send")
    public void send(@AuthenticationPrincipal DatingUserPrincipal principal,
                     @Payload ChatSendRequest request) {
        chatService.sendText(principal, request);
    }

    @MessageMapping("chat.seen")
    public void seen(@AuthenticationPrincipal DatingUserPrincipal principal,
                     @Payload ChatSeenRequest request) {
        chatService.markSeen(principal, request.matchId(), request.messageId());
    }

    @MessageMapping("chat.location")
    public void location(@AuthenticationPrincipal DatingUserPrincipal principal,
                         @Payload ChatLocationEnvelope request) {
        chatService.sendLocation(principal, request.matchId(), request.location());
    }

    public record ChatLocationEnvelope(Long matchId, ChatLocationRequest location) {
    }

    @MessageMapping("chat.react")
    public void react(@AuthenticationPrincipal DatingUserPrincipal principal,
                      @Payload ReactionEnvelope request) {
        chatService.react(principal, request.matchId(), request.messageId(), request.emoji());
    }

    public record ReactionEnvelope(Long matchId, Long messageId, String emoji) {
    }

    @MessageMapping("chat.typing")
    public void typing(@AuthenticationPrincipal DatingUserPrincipal principal,
                       @Payload ChatTypingRequest request) {
        var match = interactionPolicy.requireActiveMatch(request.matchId(), principal.getUserId());
        String otherPrincipalName = match.getUserLow().getId().equals(principal.getUserId())
                ? match.getUserHigh().getId().toString() : match.getUserLow().getId().toString();
        messagingTemplate.convertAndSendToUser(otherPrincipalName, "/queue/typing",
                new TypingEvent(request.matchId(), principal.getUserId(), request.typing()));
    }
}
