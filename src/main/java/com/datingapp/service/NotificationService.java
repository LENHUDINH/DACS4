package com.datingapp.service;

import com.datingapp.dto.notification.NotificationResponse;
import com.datingapp.entity.Call;
import com.datingapp.entity.Match;
import com.datingapp.entity.Message;
import com.datingapp.entity.Notification;
import com.datingapp.entity.User;
import com.datingapp.entity.UserPreference;
import com.datingapp.entity.enums.NotificationType;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.NotificationRepository;
import com.datingapp.repository.UserPreferenceRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.websocket.NotificationCreatedEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final UserPreferenceRepository preferenceRepository;
    private final ApplicationEventPublisher eventPublisher;

    public NotificationService(NotificationRepository notificationRepository,
                               UserRepository userRepository,
                               UserPreferenceRepository preferenceRepository,
                               ApplicationEventPublisher eventPublisher) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.preferenceRepository = preferenceRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public Notification createIfAbsent(User recipient, User actor, NotificationType type, String eventKey,
                                       Match match, Message message, Call call) {
        // Respect the recipient's per-type notification switches from the Settings page.
        if (!wantsNotification(recipient, type)) {
            return null;
        }
        Notification existing = notificationRepository.findByUser_IdAndEventKey(recipient.getId(), eventKey)
                .orElse(null);
        if (existing != null) {
            return existing;
        }
        Notification notification = new Notification(recipient, actor, type, eventKey);
        notification.setMatch(match);
        notification.setMessage(message);
        notification.setCall(call);
        Notification saved = notificationRepository.saveAndFlush(notification);
        eventPublisher.publishEvent(new NotificationCreatedEvent(recipient.getId().toString(), toResponse(saved)));
        return saved;
    }

    @Transactional(readOnly = true)
    public NotificationPage list(DatingUserPrincipal principal, int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        Page<Notification> notifications = notificationRepository.findByUser_IdOrderByIdDesc(
                principal.getUserId(), PageRequest.of(safePage, safeSize));
        List<NotificationResponse> items = notifications.getContent().stream().map(this::toResponse).toList();
        return new NotificationPage(items, safePage, safeSize, notifications.hasNext(),
                notificationRepository.countByUser_IdAndReadAtIsNull(principal.getUserId()));
    }

    @Transactional
    public NotificationResponse markRead(DatingUserPrincipal principal, Long notificationId) {
        Notification notification = notificationRepository.findById(notificationId)
                .filter(item -> item.getUser().getId().equals(principal.getUserId()))
                .orElseThrow(() -> new NotFoundException("Notification không tồn tại."));
        if (notification.getReadAt() == null) {
            notification.setReadAt(java.time.Instant.now());
        }
        return toResponse(notification);
    }

    /** Maps a notification type onto the recipient's stored switch (default: enabled). */
    private boolean wantsNotification(User recipient, NotificationType type) {
        UserPreference preference = preferenceRepository.findByUserId(recipient.getId()).orElse(null);
        if (preference == null) {
            return true;
        }
        return switch (type) {
            case LIKE_RECEIVED -> !Boolean.FALSE.equals(preference.getNotifyLikes());
            case MATCH_FOUND -> !Boolean.FALSE.equals(preference.getNotifyMatches());
            case NEW_MESSAGE -> !Boolean.FALSE.equals(preference.getNotifyMessages());
            case INCOMING_CALL, CALL_REJECTED -> !Boolean.FALSE.equals(preference.getNotifyCalls());
            default -> true;
        };
    }

    private NotificationResponse toResponse(Notification notification) {
        return new NotificationResponse(notification.getId(),
                notification.getActor() == null ? null : notification.getActor().getId(),
                notification.getNotificationType(),
                notification.getMatch() == null ? null : notification.getMatch().getId(),
                notification.getMessage() == null ? null : notification.getMessage().getId(),
                notification.getCall() == null ? null : notification.getCall().getId(),
                notification.getEventKey(), notification.getCreatedAt(), notification.getReadAt());
    }

    public record NotificationPage(List<NotificationResponse> items, int page, int size,
                                   boolean hasNext, long unreadCount) {
    }
}
