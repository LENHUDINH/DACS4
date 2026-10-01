package com.datingapp.controller;

import com.datingapp.dto.security.SessionView;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.AuditService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Self-service security: audit trail and active sign-in sessions for the current account. */
@RestController
@RequestMapping("/api/security")
public class SecurityController {

    private final AuditService auditService;
    private final SessionRegistry sessionRegistry;

    public SecurityController(AuditService auditService, SessionRegistry sessionRegistry) {
        this.auditService = auditService;
        this.sessionRegistry = sessionRegistry;
    }

    @GetMapping("/audit")
    public AuditService.AuditPage audit(@AuthenticationPrincipal DatingUserPrincipal principal,
                                        @RequestParam(defaultValue = "0") int page,
                                        @RequestParam(defaultValue = "20") int size) {
        return auditService.listFor(principal, page, size);
    }

    @GetMapping("/sessions")
    public List<SessionView> sessions(@AuthenticationPrincipal DatingUserPrincipal principal,
                                      HttpServletRequest request) {
        String currentId = request.getSession(false) == null ? null : request.getSession(false).getId();
        return sessionsOf(principal).stream()
                .map(info -> new SessionView(info.getSessionId(),
                        info.getLastRequest() == null ? null : info.getLastRequest().toInstant(),
                        info.getSessionId().equals(currentId)))
                .toList();
    }

    @DeleteMapping("/sessions/{sessionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@AuthenticationPrincipal DatingUserPrincipal principal, @PathVariable String sessionId) {
        sessionsOf(principal).stream()
                .filter(info -> info.getSessionId().equals(sessionId))
                .forEach(SessionInformation::expireNow);
        auditService.record(principal.getUserId(), "SESSION_REVOKED", "Kết thúc một phiên đăng nhập", null);
    }

    @DeleteMapping("/sessions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeOthers(@AuthenticationPrincipal DatingUserPrincipal principal, HttpServletRequest request) {
        String currentId = request.getSession(false) == null ? null : request.getSession(false).getId();
        sessionsOf(principal).stream()
                .filter(info -> !info.getSessionId().equals(currentId))
                .forEach(SessionInformation::expireNow);
        auditService.record(principal.getUserId(), "SESSION_REVOKED_ALL", "Kết thúc mọi phiên khác", null);
    }

    private List<SessionInformation> sessionsOf(DatingUserPrincipal principal) {
        String username = principal.getUsername();
        return sessionRegistry.getAllPrincipals().stream()
                .filter(candidate -> username.equals(principalName(candidate)))
                .flatMap(candidate -> sessionRegistry.getAllSessions(candidate, false).stream())
                .toList();
    }

    private static String principalName(Object principal) {
        return principal instanceof UserDetails details ? details.getUsername() : String.valueOf(principal);
    }
}
