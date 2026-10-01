package com.datingapp.service;

import com.datingapp.entity.Match;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.entity.enums.MatchStatus;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.ConflictException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.BlockRepository;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.UserRepository;
import org.springframework.stereotype.Service;

@Service
public class InteractionPolicy {

    private final UserRepository userRepository;
    private final BlockRepository blockRepository;
    private final MatchRepository matchRepository;

    public InteractionPolicy(UserRepository userRepository,
                             BlockRepository blockRepository,
                             MatchRepository matchRepository) {
        this.userRepository = userRepository;
        this.blockRepository = blockRepository;
        this.matchRepository = matchRepository;
    }

    public void assertProfileVisible(Long actorId, Long targetId) {
        User target = userRepository.findById(targetId)
                .orElseThrow(() -> new NotFoundException("Hồ sơ không tồn tại."));
        if (target.getStatus() != AccountStatus.ACTIVE || (!actorId.equals(targetId) && blockRepository.existsBetween(actorId, targetId))) {
            throw new NotFoundException("Hồ sơ không tồn tại.");
        }
    }

    public void assertCanInteract(Long actorId, Long targetId) {
        if (actorId.equals(targetId)) {
            throw new BadRequestException("Không thể tương tác với chính mình.");
        }
        User actor = activeUser(actorId);
        User target = activeUser(targetId);
        if (blockRepository.existsBetween(actor.getId(), target.getId())) {
            throw new ConflictException("Hai tài khoản không thể tương tác do đang bị chặn.");
        }
    }

    /** Non-throwing variant used when filtering a list; no exception, just a yes/no. */
    public boolean canInteract(Long actorId, Long targetId) {
        if (actorId.equals(targetId)) {
            return false;
        }
        boolean actorActive = userRepository.findById(actorId)
                .map(user -> user.getStatus() == AccountStatus.ACTIVE).orElse(false);
        boolean targetActive = userRepository.findById(targetId)
                .map(user -> user.getStatus() == AccountStatus.ACTIVE).orElse(false);
        return actorActive && targetActive && !blockRepository.existsBetween(actorId, targetId);
    }

    public Match requireActiveMatch(Long matchId, Long userId) {
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> new NotFoundException("Match không tồn tại."));
        boolean member = match.getUserLow().getId().equals(userId) || match.getUserHigh().getId().equals(userId);
        if (!member) {
            throw new NotFoundException("Match không tồn tại.");
        }
        if (match.getStatus() != MatchStatus.ACTIVE) {
            throw new ConflictException("Match đã đóng.");
        }
        Long otherId = match.getUserLow().getId().equals(userId)
                ? match.getUserHigh().getId() : match.getUserLow().getId();
        if (blockRepository.existsBetween(userId, otherId)) {
            throw new ConflictException("Hai tài khoản không thể tương tác do đang bị chặn.");
        }
        return match;
    }

    public User activeUser(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        if (user.getStatus() != AccountStatus.ACTIVE) {
            throw new ConflictException("Tài khoản không hoạt động.");
        }
        return user;
    }
}
