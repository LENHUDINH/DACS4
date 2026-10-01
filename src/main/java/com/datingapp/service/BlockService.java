package com.datingapp.service;

import com.datingapp.dto.safety.BlockResponse;
import com.datingapp.entity.Block;
import com.datingapp.entity.MatchActivity;
import com.datingapp.repository.MatchActivityRepository;
import com.datingapp.websocket.MatchStateChangedEvent;
import org.springframework.context.ApplicationEventPublisher;
import com.datingapp.entity.Match;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.MatchStatus;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.BlockRepository;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class BlockService {

    private final UserRepository userRepository;
    private final BlockRepository blockRepository;
    private final MatchRepository matchRepository;
    private final InteractionPolicy interactionPolicy;
    private final CallService callService;
    private final MatchActivityRepository activities;
    private final ApplicationEventPublisher events;

    public BlockService(UserRepository userRepository,
                        BlockRepository blockRepository,
                        MatchRepository matchRepository,
                        InteractionPolicy interactionPolicy,
                        CallService callService, MatchActivityRepository activities, ApplicationEventPublisher events) {
        this.userRepository = userRepository;
        this.blockRepository = blockRepository;
        this.matchRepository = matchRepository;
        this.interactionPolicy = interactionPolicy;
        this.callService = callService;
        this.activities = activities;
        this.events = events;
    }

    @Transactional
    public BlockResponse block(DatingUserPrincipal principal, Long targetId) {
        Long actorId = principal.getUserId();
        if (actorId.equals(targetId)) {
            throw new BadRequestException("Không thể chặn chính mình.");
        }
        lockUsers(actorId, targetId);
        User actor = interactionPolicy.activeUser(actorId);
        User target = interactionPolicy.activeUser(targetId);
        Block block = blockRepository.findByBlocker_IdAndBlocked_Id(actorId, targetId).orElse(null);
        if (block == null) {
            block = blockRepository.saveAndFlush(new Block(actor, target));
        }

        Match match = findLockedMatch(actorId, targetId);
        if (match != null) {
            if (match.getStatus() != MatchStatus.BLOCKED) {
                match.setStatus(MatchStatus.BLOCKED);
                activities.save(new MatchActivity(match, actor, MatchActivity.Kind.BLOCKED, Instant.now()));
            }
            if (match.getEndedAt() == null) {
                match.setEndedAt(Instant.now());
                match.setEndedBy(actor);
            }
            matchRepository.save(match);
            callService.closeActiveForMatch(match.getId(), "BLOCKED");
            events.publishEvent(new MatchStateChangedEvent(match.getId(), match.getUserLow().getId(), match.getUserHigh().getId(), match.getStatus()));
        }
        return new BlockResponse(targetId, block.getCreatedAt());
    }

    @Transactional
    public void unblock(DatingUserPrincipal principal, Long targetId) {
        Long actorId = principal.getUserId();
        if (actorId.equals(targetId)) {
            throw new BadRequestException("Không thể bỏ chặn chính mình.");
        }
        lockUsers(actorId, targetId);
        Block block = blockRepository.findByBlocker_IdAndBlocked_Id(actorId, targetId).orElse(null);
        if (block != null) {
            blockRepository.delete(block);
            blockRepository.flush();
        }
        Match match = findLockedMatch(actorId, targetId);
        if (match != null && match.getStatus() == MatchStatus.BLOCKED
                && !blockRepository.existsBetween(actorId, targetId)) {
            match.setStatus(MatchStatus.UNMATCHED);
            matchRepository.save(match);
        }
    }

    @Transactional(readOnly = true)
    public List<BlockResponse> list(DatingUserPrincipal principal) {
        return blockRepository.findByBlocker_IdOrderByCreatedAtDesc(principal.getUserId()).stream()
                .map(block -> new BlockResponse(block.getBlocked().getId(), block.getCreatedAt()))
                .toList();
    }

    private void lockUsers(Long firstId, Long secondId) {
        long low = Math.min(firstId, secondId);
        long high = Math.max(firstId, secondId);
        userRepository.findByIdForUpdate(low)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        userRepository.findByIdForUpdate(high)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
    }

    private Match findLockedMatch(Long firstId, Long secondId) {
        long low = Math.min(firstId, secondId);
        long high = Math.max(firstId, secondId);
        return matchRepository.findByCanonicalPairForUpdate(low, high).orElse(null);
    }
}
