package com.datingapp.websocket;

import com.datingapp.security.DatingUserPrincipal;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Set;

@Component
public class WebSocketAuthInterceptor implements ChannelInterceptor {

    private static final Set<String> ALLOWED_SUBSCRIPTIONS = Set.of(
            "/user/queue/chat", "/user/queue/chat-seen", "/user/queue/chat-reaction", "/user/queue/chat-updated", "/user/queue/typing",
            "/user/queue/notifications", "/user/queue/matching", "/user/queue/matches", "/user/queue/presence",
            "/user/queue/calls", "/user/queue/errors");
    private static final Set<String> ALLOWED_SENDS = Set.of(
            "/app/chat.send", "/app/chat.seen", "/app/chat.typing", "/app/chat.location", "/app/chat.react",
            "/app/call.request", "/app/call.accept", "/app/call.reject", "/app/call.cancel",
            "/app/call.end", "/app/call.offer", "/app/call.answer", "/app/call.ice",
            "/app/call.connected");

    private final PresenceService presenceService;

    public WebSocketAuthInterceptor(PresenceService presenceService) {
        this.presenceService = presenceService;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(message);
        StompCommand command = accessor.getCommand();
        if (command == StompCommand.CONNECT) {
            if (!(accessor.getUser() instanceof Authentication authentication)
                    || !(authentication.getPrincipal() instanceof DatingUserPrincipal principal)
                    || !authentication.isAuthenticated()) {
                throw new MessagingException("WebSocket cần session đăng nhập.");
            }
            Object token = accessor.getSessionAttributes() == null ? null
                    : accessor.getSessionAttributes().get(CsrfHandshakeInterceptor.CSRF_ATTRIBUTE);
            String submitted = accessor.getFirstNativeHeader("X-XSRF-TOKEN");
            if (!(token instanceof String expected) || submitted == null
                    || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                    submitted.getBytes(StandardCharsets.UTF_8))) {
                throw new MessagingException("WebSocket thiếu CSRF token hợp lệ.");
            }
            presenceService.connected(principal.getUserId(), accessor.getSessionId());
        } else if (command == StompCommand.DISCONNECT
                && accessor.getUser() instanceof Authentication authentication
                && authentication.getPrincipal() instanceof DatingUserPrincipal principal) {
            presenceService.disconnected(principal.getUserId(), accessor.getSessionId());
        } else if (command == StompCommand.SUBSCRIBE) {
            requireAuthenticated(accessor);
            if (!ALLOWED_SUBSCRIPTIONS.contains(accessor.getDestination())) {
                throw new MessagingException("Không có quyền subscribe destination này.");
            }
        } else if (command == StompCommand.SEND) {
            requireAuthenticated(accessor);
            if (!ALLOWED_SENDS.contains(accessor.getDestination())) {
                throw new MessagingException("Không có quyền gửi tới destination này.");
            }
        } else if (command != null && command != StompCommand.UNSUBSCRIBE) {
            requireAuthenticated(accessor);
        }
        return message;
    }

    private void requireAuthenticated(StompHeaderAccessor accessor) {
        if (!(accessor.getUser() instanceof Authentication authentication)
                || !(authentication.getPrincipal() instanceof DatingUserPrincipal)
                || !authentication.isAuthenticated()) {
            throw new MessagingException("WebSocket cần session đăng nhập.");
        }
    }
}
