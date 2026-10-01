package com.datingapp.service;

import com.datingapp.entity.Match;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.MatchSource;
import com.datingapp.entity.enums.NotificationType;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.BlockRepository;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RandomMatchService {

    private final UserRepository userRepository;
    private final BlockRepository blockRepository;
    private final MatchRepository matchRepository;
    private final MatchService matchService;
    private final NotificationService notificationService;
    private final RandomMatchEligibility eligibility;

    public RandomMatchService(UserRepository userRepository,
                              BlockRepository blockRepository,
                              MatchRepository matchRepository,
                              MatchService matchService,
                              NotificationService notificationService,
                              RandomMatchEligibility eligibility) {
        this.userRepository = userRepository;
        this.blockRepository = blockRepository;
        this.matchRepository = matchRepository;
        this.matchService = matchService;
        this.notificationService = notificationService;
        this.eligibility = eligibility;
    }

    @Transactional
    public RandomMatchResult create(Long firstId, Long secondId) {
        long lowId = Math.min(firstId, secondId);
        long highId = Math.max(firstId, secondId);
        User low = userRepository.findByIdForUpdate(lowId)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        User high = userRepository.findByIdForUpdate(highId)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        if (!eligibility.canPair(lowId, highId)
                || blockRepository.existsBetween(lowId, highId)
                || matchRepository.findByCanonicalPairForUpdate(lowId, highId).isPresent()) {
            throw new NoMatchAvailableException("Cặp không còn phù hợp.");
        }
        Match match = matchService.createIfAbsent(low, high, MatchSource.RANDOM);
        notificationService.createIfAbsent(low, high, NotificationType.MATCH_FOUND,
                "match:" + match.getId() + ":user:" + lowId, match, null, null);
        notificationService.createIfAbsent(high, low, NotificationType.MATCH_FOUND,
                "match:" + match.getId() + ":user:" + highId, match, null, null);
        return new RandomMatchResult(match.getId(), lowId, highId);
    }

    public record RandomMatchResult(Long matchId, Long lowUserId, Long highUserId) {
    }
}
