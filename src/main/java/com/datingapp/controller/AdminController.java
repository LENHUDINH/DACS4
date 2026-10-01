package com.datingapp.controller;

import com.datingapp.dto.moderation.ReportView;
import com.datingapp.dto.moderation.SensitiveMessageView;
import com.datingapp.entity.enums.ReportStatus;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.ModerationService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Moderation console API. Access is restricted to ROLE_ADMIN in SecurityConfig. */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final ModerationService moderationService;

    public AdminController(ModerationService moderationService) {
        this.moderationService = moderationService;
    }

    @GetMapping("/reports")
    public List<ReportView> reports(@AuthenticationPrincipal DatingUserPrincipal principal,
                                    @RequestParam(required = false) ReportStatus status) {
        return moderationService.listReports(principal, status);
    }

    @PostMapping("/reports/{reportId}/status")
    public ReportView updateStatus(@AuthenticationPrincipal DatingUserPrincipal principal,
                                   @PathVariable Long reportId,
                                   @RequestBody ReportStatusRequest request) {
        return moderationService.updateReportStatus(principal, reportId, request == null ? null : request.status());
    }

    @GetMapping("/messages")
    public List<SensitiveMessageView> sensitiveMessages(@AuthenticationPrincipal DatingUserPrincipal principal,
                                                        @RequestParam(defaultValue = "50") int limit) {
        return moderationService.listSensitiveMessages(principal, limit);
    }

    @PostMapping("/messages/{messageId}/clear")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearSensitivity(@AuthenticationPrincipal DatingUserPrincipal principal,
                                 @PathVariable Long messageId) {
        moderationService.clearSensitivity(principal, messageId);
    }

    public record ReportStatusRequest(ReportStatus status) {
    }

    @PostMapping("/users/{userId}/verify")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void verify(@AuthenticationPrincipal DatingUserPrincipal principal,
                       @PathVariable Long userId,
                       @RequestBody VerifyRequest request) {
        moderationService.setVerified(principal, userId, request != null && request.verified());
    }

    public record VerifyRequest(boolean verified) {
    }
}
