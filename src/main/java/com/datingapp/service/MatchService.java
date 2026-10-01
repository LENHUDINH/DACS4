package com.datingapp.service;

import com.datingapp.entity.Match;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.MatchSource;
import com.datingapp.entity.enums.MatchStatus;
import com.datingapp.exception.ConflictException;
import com.datingapp.repository.MatchRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MatchService {

    private final MatchRepository matchRepository;

    public MatchService(MatchRepository matchRepository) {
        this.matchRepository = matchRepository;
    }

    @Transactional
    public Match createIfAbsent(User first, User second, MatchSource source) {
        User low = first.getId() < second.getId() ? first : second;
        User high = first.getId() < second.getId() ? second : first;
        Match existing = matchRepository.findByCanonicalPair(low.getId(), high.getId()).orElse(null);
        if (existing != null) {
            if (existing.getStatus() != MatchStatus.ACTIVE) {
                throw new ConflictException("Cặp này đã kết thúc và không thể ghép lại.");
            }
            return existing;
        }
        Match match = new Match(low, high, source);
        return matchRepository.saveAndFlush(match);
    }
}
