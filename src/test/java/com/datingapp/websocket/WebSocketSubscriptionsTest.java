package com.datingapp.websocket;

import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.security.DatingUserPrincipal;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.security.Principal;
import java.util.List;

import static org.assertj.core.api.Assertions.*;

/** A rejected subscription sends STOMP ERROR and closes the otherwise connected socket. */
class WebSocketSubscriptionsTest {
    private final WebSocketAuthInterceptor interceptor = new WebSocketAuthInterceptor(null);
    private final DatingUserPrincipal owner = new DatingUserPrincipal(7L, "test@example.test", "hash", AccountStatus.ACTIVE);
    private final Principal session = new UsernamePasswordAuthenticationToken(owner, null, owner.getAuthorities());

    @Test void completeChatInitializationCanSubscribeToItsUserQueuesIncludingRecallAndPinUpdates() {
        for (String destination : List.of("/user/queue/chat", "/user/queue/chat-seen",
                "/user/queue/chat-reaction", "/user/queue/chat-updated", "/user/queue/typing",
                "/user/queue/presence", "/user/queue/matches", "/user/queue/notifications",
                "/user/queue/errors", "/user/queue/calls")) {
            Message<byte[]> subscription = subscribe(session, destination);
            assertThat(interceptor.preSend(subscription, null)).as(destination).isSameAs(subscription);
        }
    }

    @Test void updateQueueDoesNotAllowOtherUsersRawBrokerQueuesOrSimilarDestinations() {
        for (String destination : List.of("/user/8/queue/chat-updated", "/queue/chat-updated",
                "/topic/chat-updated", "/user/queue/chat-updated-extra", "/user/queue/chat-updated/8")) {
            assertThatThrownBy(() -> interceptor.preSend(subscribe(session, destination), null))
                    .as(destination).isInstanceOf(MessagingException.class);
        }
    }

    @Test void updateSubscriptionsStillRequireAnAuthenticatedSessionPrincipal() {
        assertThatThrownBy(() -> interceptor.preSend(subscribe(null, "/user/queue/chat-updated"), null))
                .isInstanceOf(MessagingException.class);
        var unauthenticated = new UsernamePasswordAuthenticationToken(owner, "hash");
        assertThatThrownBy(() -> interceptor.preSend(subscribe(unauthenticated, "/user/queue/chat-updated"), null))
                .isInstanceOf(MessagingException.class);
    }

    private Message<byte[]> subscribe(Principal principal, String destination) {
        var headers = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        headers.setSessionId("chat-session");
        headers.setSubscriptionId("updates");
        headers.setDestination(destination);
        headers.setUser(principal);
        return MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
    }
}
