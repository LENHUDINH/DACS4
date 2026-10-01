package com.datingapp.websocket;

import com.datingapp.repository.UserPreferenceRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.repository.MatchRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class PresenceService {

    private final ConcurrentHashMap<Long, Set<String>> sessionsByUser = new ConcurrentHashMap<>();
    private final ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider;
    private final UserRepository userRepository;
    private final MatchRepository matchRepository;
    private final UserPreferenceRepository preferenceRepository;

    public PresenceService(ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider,
                           UserRepository userRepository,
                           MatchRepository matchRepository,
                           UserPreferenceRepository preferenceRepository) {
        this.messagingTemplateProvider = messagingTemplateProvider;
        this.userRepository = userRepository;
        this.matchRepository = matchRepository;
        this.preferenceRepository = preferenceRepository;
    }

    public void connected(Long userId, String sessionId) {
        boolean[] wasOffline = {false};
        sessionsByUser.compute(userId, (ignored, current) -> {
            if (current == null) {
                current = ConcurrentHashMap.newKeySet();
                wasOffline[0] = true;
            }
            current.add(sessionId);
            return current;
        });
        if (wasOffline[0]) {
            publish(userId, true);
        }
    }

    public void disconnected(Long userId, String sessionId) {
        boolean[] wentOffline = {false};
        sessionsByUser.computeIfPresent(userId, (ignored, sessions) -> {
            sessions.remove(sessionId);
            if (sessions.isEmpty()) {
                wentOffline[0] = true;
                return null;
            }
            return sessions;
        });
        if (wentOffline[0]) {
            userRepository.findById(userId).ifPresent(user -> {
                user.setLastSeenAt(Instant.now());
                userRepository.save(user);
            });
            publish(userId, false);
        }
    }

    public boolean isOnline(Long userId) {
        Set<String> sessions = sessionsByUser.get(userId);
        return sessions != null && !sessions.isEmpty();
    }

    private void publish(Long userId, boolean online) {
        // "Hide online status" keeps presence private: nothing is broadcast for this user.
        boolean hidden = preferenceRepository.findByUserId(userId)
                .map(preference -> Boolean.TRUE.equals(preference.getHideOnlineStatus()))
                .orElse(false);
        if (hidden) {
            return;
        }
        PresenceEvent event = new PresenceEvent(userId, online, Instant.now());
        for (Long counterpartId : matchRepository.findActiveCounterpartIds(userId)) {
            messagingTemplateProvider.getObject().convertAndSendToUser(
                    counterpartId.toString(), "/queue/presence", event);
        }
    }
}
