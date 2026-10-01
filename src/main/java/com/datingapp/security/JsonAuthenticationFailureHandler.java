package com.datingapp.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;

import java.io.IOException;
import java.time.Duration;
import java.util.Map;

public class JsonAuthenticationFailureHandler implements AuthenticationFailureHandler {

    private static final int MAX_FAILURES_PER_ACCOUNT = 5;
    private static final int MAX_FAILURES_PER_ADDRESS = 20;
    private static final Duration LOCKOUT = Duration.ofMinutes(15);

    private final ObjectMapper objectMapper;
    private final RateLimitService rateLimiter;
    private final com.datingapp.service.AuditService auditService;

    public JsonAuthenticationFailureHandler(ObjectMapper objectMapper, RateLimitService rateLimiter,
                                            com.datingapp.service.AuditService auditService) {
        this.objectMapper = objectMapper;
        this.rateLimiter = rateLimiter;
        this.auditService = auditService;
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest request,
                                        HttpServletResponse response,
                                        AuthenticationException exception) throws IOException, ServletException {
        // Count the failure against both the source address and the targeted account.
        // The address threshold is higher so one attacker cannot lock out a shared network.
        rateLimiter.fail("fail:" + RateLimitFilter.clientIp(request), MAX_FAILURES_PER_ADDRESS, LOCKOUT);
        String email = RateLimitFilter.normalizeEmail(request.getParameter("email"));
        if (email != null) {
            rateLimiter.fail("fail:" + email, MAX_FAILURES_PER_ACCOUNT, LOCKOUT);
        }
        auditService.recordForEmail(email, "LOGIN_FAILED", null, RateLimitFilter.clientIp(request));

        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType("application/problem+json");
        response.setCharacterEncoding("UTF-8");
        objectMapper.writeValue(response.getWriter(), Map.of(
                "title", "INVALID_CREDENTIALS",
                "status", HttpServletResponse.SC_UNAUTHORIZED,
                "detail", "Email hoặc mật khẩu không đúng.",
                "code", "INVALID_CREDENTIALS"
        ));
    }
}
