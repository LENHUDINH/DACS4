package com.datingapp.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** Blocks brute-force login attempts, registration floods, and runaway API traffic. */
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Duration LOGIN_WINDOW = Duration.ofMinutes(5);
    private static final int LOGIN_LIMIT = 10;
    private static final Duration REGISTER_WINDOW = Duration.ofHours(1);
    private static final int REGISTER_LIMIT = 5;
    private static final Duration API_WINDOW = Duration.ofMinutes(1);
    private static final int API_LIMIT = 240;

    private final RateLimitService limiter;
    private final ObjectMapper objectMapper;

    public RateLimitFilter(RateLimitService limiter, ObjectMapper objectMapper) {
        this.limiter = limiter;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI();
        String method = request.getMethod();
        boolean mutating = !("GET".equals(method) || "HEAD".equals(method) || "OPTIONS".equals(method));
        String ip = clientIp(request);

        if ("/api/auth/login".equals(path) && "POST".equals(method)) {
            String email = normalizeEmail(request.getParameter("email"));
            if (limiter.isBlocked("fail:" + ip) || (email != null && limiter.isBlocked("fail:" + email))) {
                long seconds = Math.max(limiter.blockedSeconds("fail:" + ip),
                        email == null ? 0 : limiter.blockedSeconds("fail:" + email));
                reject(response, seconds, "Đăng nhập tạm khoá do quá nhiều lần sai. Vui lòng thử lại sau.");
                return;
            }
            if (!limiter.tryConsume("rl:login:" + ip, LOGIN_LIMIT, LOGIN_WINDOW)) {
                reject(response, LOGIN_WINDOW.toSeconds(), "Quá nhiều lần thử đăng nhập. Vui lòng chờ vài phút.");
                return;
            }
        } else if ("/api/auth/register".equals(path) && "POST".equals(method)) {
            if (!limiter.tryConsume("rl:register:" + ip, REGISTER_LIMIT, REGISTER_WINDOW)) {
                reject(response, REGISTER_WINDOW.toSeconds(), "Bạn đã tạo quá nhiều tài khoản. Vui lòng thử lại sau.");
                return;
            }
        } else if (path.startsWith("/api/") && mutating) {
            if (!limiter.tryConsume("rl:api:" + ip, API_LIMIT, API_WINDOW)) {
                reject(response, API_WINDOW.toSeconds(), "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít giây.");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    /** Resolved by RemoteIpValve behind the local proxy, so the real client address is used. */
    public static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            String first = forwarded.split(",")[0].trim();
            if (!first.isEmpty()) {
                return first;
            }
        }
        String remote = request.getRemoteAddr();
        return remote == null ? "unknown" : remote;
    }

    public static String normalizeEmail(String email) {
        if (email == null) {
            return null;
        }
        String trimmed = email.trim().toLowerCase(Locale.ROOT);
        return trimmed.isEmpty() ? null : trimmed;
    }

    private void reject(HttpServletResponse response, long retryAfterSeconds, String detail) throws IOException {
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        if (retryAfterSeconds > 0) {
            response.setHeader("Retry-After", Long.toString(retryAfterSeconds));
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", "TOO_MANY_REQUESTS");
        body.put("status", HttpStatus.TOO_MANY_REQUESTS.value());
        body.put("detail", detail);
        body.put("code", "TOO_MANY_REQUESTS");
        objectMapper.writeValue(response.getWriter(), body);
    }
}
