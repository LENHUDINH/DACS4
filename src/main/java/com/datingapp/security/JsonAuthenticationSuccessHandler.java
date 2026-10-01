package com.datingapp.security;

import com.datingapp.dto.auth.AuthResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;

import java.io.IOException;
import java.util.Map;

public class JsonAuthenticationSuccessHandler implements AuthenticationSuccessHandler {

    private final ObjectMapper objectMapper;
    private final RateLimitService rateLimiter;
    private final com.datingapp.service.AuditService auditService;
    private final com.datingapp.service.AccountSecurityService accountSecurity;

    public JsonAuthenticationSuccessHandler(ObjectMapper objectMapper, RateLimitService rateLimiter,
                                            com.datingapp.service.AuditService auditService,
                                            com.datingapp.service.AccountSecurityService accountSecurity) {
        this.objectMapper = objectMapper;
        this.rateLimiter = rateLimiter;
        this.auditService = auditService;
        this.accountSecurity = accountSecurity;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request,
                                        HttpServletResponse response,
                                        Authentication authentication) throws IOException, ServletException {
        DatingUserPrincipal principal = (DatingUserPrincipal) authentication.getPrincipal();

        // Second factor: the password was correct, but TOTP must also be correct.
        if (accountSecurity.requiresTotp(principal.getUserId())
                && !accountSecurity.verifyTotpFor(principal.getUserId(), request.getParameter("totp"))) {
            // Never leave a half-authenticated session behind.
            jakarta.servlet.http.HttpSession session = request.getSession(false);
            if (session != null) {
                session.invalidate();
            }
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
            auditService.record(principal.getUserId(), "LOGIN_FAILED", "Thiếu hoặc sai mã 2FA",
                    RateLimitFilter.clientIp(request));
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/problem+json");
            response.setCharacterEncoding("UTF-8");
            objectMapper.writeValue(response.getWriter(), Map.of(
                    "title", "TOTP_REQUIRED",
                    "status", HttpServletResponse.SC_UNAUTHORIZED,
                    "detail", "Tài khoản có bật xác thực 2 lớp. Nhập mã xác thực hoặc mã dự phòng.",
                    "code", "TOTP_REQUIRED"
            ));
            return;
        }

        // A successful login clears the brute-force counters for this address and account.
        rateLimiter.clear("fail:" + RateLimitFilter.clientIp(request));
        String email = RateLimitFilter.normalizeEmail(request.getParameter("email"));
        if (email != null) {
            rateLimiter.clear("fail:" + email);
        }

        auditService.record(principal.getUserId(), "LOGIN_SUCCESS", null, RateLimitFilter.clientIp(request));
        response.setStatus(HttpServletResponse.SC_OK);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        objectMapper.writeValue(response.getWriter(),
                new AuthResponse(principal.getUserId(), principal.getEmail(), principal.getStatus().name(),
                        principal.getRole().name()));
    }
}
