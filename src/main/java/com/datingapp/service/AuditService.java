package com.datingapp.service;

import com.datingapp.dto.security.AuditEventView;
import com.datingapp.entity.AuditEvent;
import com.datingapp.entity.User;
import com.datingapp.repository.AuditEventRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Writes and reads the security audit trail.
 *
 * <p>Recording must never break the action it describes, so failures are swallowed:
 * a missing audit row is preferable to a failed login or password change.
 */
@Service
public class AuditService {

    private final AuditEventRepository auditRepository;
    private final UserRepository userRepository;

    public AuditService(AuditEventRepository auditRepository, UserRepository userRepository) {
        this.auditRepository = auditRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public void record(Long actorId, String action, String detail, String ip) {
        try {
            User actor = actorId == null ? null : userRepository.findById(actorId).orElse(null);
            auditRepository.save(new AuditEvent(actor, trim(action, 40), trim(detail, 200), trim(ip, 64)));
        } catch (RuntimeException ignored) {
            // Auditing is best-effort and must not surface to the caller.
        }
    }

    /**
     * Records an event against the account that owns an email address.
     *
     * <p>Used for failed sign-ins: the request is unauthenticated, but the attempt still
     * belongs in the target account's audit trail so the owner can spot an attack.
     * An unknown email is recorded without an actor and therefore stays private.
     */
    @Transactional
    public void recordForEmail(String email, String action, String detail, String ip) {
        Long actorId = email == null ? null : userRepository.findByEmail(email).map(User::getId).orElse(null);
        record(actorId, action, detail, ip);
    }

    @Transactional(readOnly = true)
    public AuditPage listFor(DatingUserPrincipal principal, int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        Page<AuditEvent> result = auditRepository.findByActor_IdOrderByIdDesc(
                principal.getUserId(), PageRequest.of(safePage, safeSize));
        List<AuditEventView> items = result.getContent().stream()
                .map(event -> new AuditEventView(event.getId(), event.getAction(), event.getDetail(),
                        event.getIp(), event.getCreatedAt()))
                .toList();
        return new AuditPage(items, safePage, safeSize, result.hasNext());
    }

    private static String trim(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }

    public record AuditPage(List<AuditEventView> items, int page, int size, boolean hasNext) {
    }
}
