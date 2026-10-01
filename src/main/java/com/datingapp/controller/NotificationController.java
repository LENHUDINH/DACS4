package com.datingapp.controller;

import com.datingapp.dto.notification.NotificationResponse;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.NotificationService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public NotificationService.NotificationPage list(@AuthenticationPrincipal DatingUserPrincipal principal,
                                                     @RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "20") int size) {
        return notificationService.list(principal, page, size);
    }

    @PostMapping("/{notificationId}/read")
    public NotificationResponse markRead(@AuthenticationPrincipal DatingUserPrincipal principal,
                                         @PathVariable Long notificationId) {
        return notificationService.markRead(principal, notificationId);
    }
}
