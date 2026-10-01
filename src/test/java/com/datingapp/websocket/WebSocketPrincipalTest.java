package com.datingapp.websocket;

import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.security.DatingUserPrincipal;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.messaging.handler.invocation.HandlerMethodArgumentResolver;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.messaging.context.SecurityContextChannelInterceptor;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class WebSocketPrincipalTest {

    @Test
    void configuredResolverUsesSessionIdentityInsteadOfClientPayload() throws Exception {
        var resolvers = new ArrayList<HandlerMethodArgumentResolver>();
        var config = new WebSocketConfig(null, "http://localhost:*");
        config.addArgumentResolvers(resolvers);
        var registration = new TestChannelRegistration();
        config.configureClientInboundChannel(registration);
        var contextInterceptor = registration.interceptors().stream()
                .filter(SecurityContextChannelInterceptor.class::isInstance)
                .map(SecurityContextChannelInterceptor.class::cast).findFirst().orElseThrow();
        var principal = new DatingUserPrincipal(7L, "test@example.test", "hash", AccountStatus.ACTIVE);
        var headers = SimpMessageHeaderAccessor.create();
        headers.setUser(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        var message = MessageBuilder.createMessage("{\"userId\":999}", headers.getMessageHeaders());
        var parameter = new MethodParameter(Handler.class.getDeclaredMethod("handle", DatingUserPrincipal.class), 0);
        var resolver = resolvers.stream().filter(item -> item.supportsParameter(parameter)).findFirst().orElseThrow();

        SecurityContextHolder.clearContext();
        contextInterceptor.beforeHandle(message, null, null);
        try {
            assertThat(resolver.resolveArgument(parameter, message)).isSameAs(principal);
        } finally {
            contextInterceptor.afterMessageHandled(message, null, null, null);
        }
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    static class TestChannelRegistration extends ChannelRegistration {
        List<ChannelInterceptor> interceptors() { return getInterceptors(); }
    }

    static class Handler {
        public void handle(@AuthenticationPrincipal DatingUserPrincipal principal) { }
    }
}
