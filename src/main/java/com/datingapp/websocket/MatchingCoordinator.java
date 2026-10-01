package com.datingapp.websocket;

import com.datingapp.dto.matching.MatchingStatusResponse;
import com.datingapp.entity.enums.MatchingState;
import com.datingapp.exception.ConflictException;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.NoMatchAvailableException;
import com.datingapp.service.RandomMatchEligibility;
import com.datingapp.service.RandomMatchService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class MatchingCoordinator {

    private static final Duration SEARCH_TIMEOUT = Duration.ofSeconds(120);
    private static final Duration COMPLETED_STATUS_RETENTION = Duration.ofMinutes(2);
    private final Map<Long, QueueEntry> queue = new LinkedHashMap<>();
    private final Map<Long, CompletedStatus> completed = new ConcurrentHashMap<>();
    private final ReentrantLock queueLock = new ReentrantLock();
    private final RandomMatchEligibility eligibility;
    private final RandomMatchService randomMatchService;
    private final UserRepository userRepository;
    private final ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider;

    public MatchingCoordinator(RandomMatchEligibility eligibility,
                               RandomMatchService randomMatchService,
                               UserRepository userRepository,
                               ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider) {
        this.eligibility = eligibility;
        this.randomMatchService = randomMatchService;
        this.userRepository = userRepository;
        this.messagingTemplateProvider = messagingTemplateProvider;
    }

    public MatchingStatusResponse start(DatingUserPrincipal principal) {
        if (!eligibility.isReady(principal.getUserId())) {
            throw new ConflictException("Hãy hoàn thiện hồ sơ và thêm ít nhất một ảnh trước khi tìm ghép đôi.");
        }
        cleanupExpired();
        queueLock.lock();
        QueueEntry entry;
        try {
            QueueEntry existing = queue.get(principal.getUserId());
            if (existing != null) {
                return searching(existing);
            }
            MatchingStatusResponse previous = completedStatus(principal.getUserId());
            if (previous != null && previous.state() == MatchingState.MATCH_FOUND) {
                return previous;
            }
            completed.remove(principal.getUserId());
            entry = new QueueEntry(principal.getUserId(), UUID.randomUUID(), Instant.now());
            queue.put(principal.getUserId(), entry);
        } finally {
            queueLock.unlock();
        }
        tryPair();
        MatchingStatusResponse result = completedStatus(principal.getUserId());
        return result == null ? searching(entry) : result;
    }

    public void cancel(DatingUserPrincipal principal) {
        queueLock.lock();
        try {
            queue.remove(principal.getUserId());
        } finally {
            queueLock.unlock();
        }
    }

    public MatchingStatusResponse status(DatingUserPrincipal principal) {
        cleanupExpired();
        MatchingStatusResponse result = completedStatus(principal.getUserId());
        if (result != null) {
            return result;
        }
        QueueEntry entry;
        queueLock.lock();
        try {
            entry = queue.get(principal.getUserId());
        } finally {
            queueLock.unlock();
        }
        return entry == null ? new MatchingStatusResponse(null, MatchingState.READY, null, null, "Sẵn sàng tìm kiếm.") : searching(entry);
    }

    @Scheduled(fixedDelay = 5000)
    public void scheduledCleanup() {
        cleanupExpired();
        tryPair();
    }

    private void tryPair() {
        cleanupExpired();
        List<QueueEntry> entries;
        queueLock.lock();
        try {
            entries = new ArrayList<>(queue.values());
        } finally {
            queueLock.unlock();
        }
        for (int i = 0; i < entries.size(); i++) {
            QueueEntry first = entries.get(i);
            List<QueueEntry> compatible = entries.subList(i + 1, entries.size()).stream()
                    .filter(candidate -> eligibility.canPair(first.userId(), candidate.userId()))
                    .toList();
            if (compatible.isEmpty()) {
                continue;
            }
            QueueEntry second = compatible.get(ThreadLocalRandom.current().nextInt(compatible.size()));
            if (!removePair(first, second)) {
                continue;
            }
            RandomMatchService.RandomMatchResult result;
            try {
                result = randomMatchService.create(first.userId(), second.userId());
            } catch (NoMatchAvailableException exception) {
                restore(first);
                restore(second);
                return;
            } catch (RuntimeException exception) {
                restore(first);
                restore(second);
                throw exception;
            }
            complete(first, second, result);
            return;
        }
    }

    private boolean removePair(QueueEntry first, QueueEntry second) {
        queueLock.lock();
        try {
            if (queue.get(first.userId()) != first || queue.get(second.userId()) != second) {
                return false;
            }
            queue.remove(first.userId());
            queue.remove(second.userId());
            return true;
        } finally {
            queueLock.unlock();
        }
    }

    private void restore(QueueEntry entry) {
        if (!expired(entry)) {
            queueLock.lock();
            try {
                queue.putIfAbsent(entry.userId(), entry);
            } finally {
                queueLock.unlock();
            }
        }
    }

    private void complete(QueueEntry first, QueueEntry second, RandomMatchService.RandomMatchResult result) {
        MatchingStatusResponse firstResult = new MatchingStatusResponse(first.searchId(), MatchingState.MATCH_FOUND,
                result.matchId(), second.userId(), "Bạn đã được ghép.");
        MatchingStatusResponse secondResult = new MatchingStatusResponse(second.searchId(), MatchingState.MATCH_FOUND,
                result.matchId(), first.userId(), "Bạn đã được ghép.");
        storeCompleted(first.userId(), firstResult);
        storeCompleted(second.userId(), secondResult);
        messagingTemplateProvider.getObject().convertAndSendToUser(
                first.userId().toString(), "/queue/matching", toEvent(firstResult));
        messagingTemplateProvider.getObject().convertAndSendToUser(
                second.userId().toString(), "/queue/matching", toEvent(secondResult));
    }

    private void cleanupExpired() {
        Instant now = Instant.now();
        List<QueueEntry> expired = new ArrayList<>();
        queueLock.lock();
        try {
            queue.entrySet().removeIf(entry -> {
                if (entry.getValue().expiresAt().isBefore(now)) {
                    expired.add(entry.getValue());
                    return true;
                }
                return false;
            });
        } finally {
            queueLock.unlock();
        }
        for (QueueEntry entry : expired) {
            MatchingStatusResponse state = new MatchingStatusResponse(entry.searchId(), MatchingState.EXPIRED,
                    null, null, "Hết thời gian tìm kiếm. Bạn có thể thử lại.");
            storeCompleted(entry.userId(), state);
            messagingTemplateProvider.getObject().convertAndSendToUser(
                    entry.userId().toString(), "/queue/matching", toEvent(state));
        }
        completed.entrySet().removeIf(entry -> entry.getValue().expiresAt().isBefore(now));
    }

    private MatchingStatusResponse completedStatus(Long userId) {
        CompletedStatus result = completed.get(userId);
        if (result == null) {
            return null;
        }
        if (result.expiresAt().isBefore(Instant.now())) {
            completed.remove(userId, result);
            return null;
        }
        return result.status();
    }

    private void storeCompleted(Long userId, MatchingStatusResponse status) {
        completed.put(userId, new CompletedStatus(status, Instant.now().plus(COMPLETED_STATUS_RETENTION)));
    }

    private boolean expired(QueueEntry entry) {
        return entry.expiresAt().isBefore(Instant.now());
    }

    private MatchingStatusResponse searching(QueueEntry entry) {
        return new MatchingStatusResponse(entry.searchId(), MatchingState.SEARCHING, null, null,
                "Đang tìm người phù hợp.");
    }

    private MatchingEvent toEvent(MatchingStatusResponse status) {
        return new MatchingEvent(status.searchId(), status.state(), status.matchId(), status.otherUserId(), status.message());
    }

    private record QueueEntry(Long userId, UUID searchId, Instant startedAt) {
        private Instant expiresAt() {
            return startedAt.plus(SEARCH_TIMEOUT);
        }
    }

    private record CompletedStatus(MatchingStatusResponse status, Instant expiresAt) {
    }
}
