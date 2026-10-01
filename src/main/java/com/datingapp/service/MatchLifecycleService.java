package com.datingapp.service;

import com.datingapp.dto.match.MatchResponse;
import com.datingapp.dto.match.MatchHistoryResponse;
import com.datingapp.entity.Match;
import com.datingapp.entity.MatchActivity;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.*;
import com.datingapp.exception.ConflictException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.*;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.websocket.MatchStateChangedEvent;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Service
public class MatchLifecycleService {
    private final MatchRepository matches;
    private final MatchActivityRepository activities;
    private final UserRepository users;
    private final BlockRepository blocks;
    private final CallService calls;
    private final ApplicationEventPublisher events;
    private final Duration undoWindow;

    public MatchLifecycleService(MatchRepository matches, MatchActivityRepository activities,
            UserRepository users, BlockRepository blocks, CallService calls, ApplicationEventPublisher events,
            @Value("${app.matches.undo-window:PT10M}") Duration undoWindow) {
        this.matches = matches; this.activities = activities; this.users = users;
        this.blocks = blocks; this.calls = calls; this.events = events; this.undoWindow = undoWindow;
        if (undoWindow.isNegative() || undoWindow.isZero()) throw new IllegalArgumentException("Undo window must be positive");
    }

    @Transactional(readOnly = true)
    public List<MatchResponse> listActive(DatingUserPrincipal principal) {
        return matches.findAllForUser(principal.getUserId()).stream()
                .filter(match -> match.getStatus() == MatchStatus.ACTIVE)
                .map(match -> new MatchResponse(match.getId(), other(match, principal.getUserId()).getId(),
                        match.getSource(), match.getStatus(), match.getCreatedAt(), match.getUpdatedAt())).toList();
    }

    @Transactional(readOnly = true)
    public HistoryPage history(DatingUserPrincipal principal, MatchStatus status, MatchSource source, int page, int size) {
        var result = matches.findHistory(principal.getUserId(), status, source,
                PageRequest.of(Math.max(0, page), Math.max(1, Math.min(30, size))));
        return new HistoryPage(result.getContent().stream().map(m -> response(m, principal.getUserId())).toList(),
                result.getNumber(), result.hasNext(), result.getTotalElements(), undoWindow.toSeconds());
    }

    @Transactional(readOnly = true)
    public ActivityPage activities(DatingUserPrincipal principal, Long matchId, int page) {
        Match match = member(matchId, principal.getUserId(), false);
        var result = activities.findByMatch_IdOrderByIdDesc(matchId, PageRequest.of(Math.max(0, page), 20));
        return new ActivityPage(result.getContent().stream().map(a -> new ActivityResponse(a.getId(), a.getKind(),
                a.getKind() != MatchActivity.Kind.BLOCKED && a.getActor().getId().equals(principal.getUserId()),
                a.getCreatedAt())).toList(), result.getNumber(), result.hasNext(), match.getCreatedAt());
    }

    @Transactional
    public MatchHistoryResponse unmatch(DatingUserPrincipal principal, Long matchId) {
        Match match = lockedPair(matchId, principal.getUserId());
        if (match.getStatus() == MatchStatus.ACTIVE) {
            Instant now = Instant.now();
            match.setStatus(MatchStatus.UNMATCHED); match.setEndedAt(now);
            match.setEndedBy(actor(match, principal.getUserId()));
            activities.saveAndFlush(new MatchActivity(match, match.getEndedBy(), MatchActivity.Kind.UNMATCHED, now));
            matches.saveAndFlush(match);
            calls.closeActiveForMatch(matchId, "UNMATCHED");
            changed(match);
        } else if (match.getStatus() == MatchStatus.UNMATCHED && match.getEndedBy() != null
                && !match.getEndedBy().getId().equals(principal.getUserId())) {
            // Both members cancelled (possibly in concurrent tabs): neither may undo the other's choice.
            match.setEndedBy(null);
            activities.saveAndFlush(new MatchActivity(match, actor(match, principal.getUserId()), MatchActivity.Kind.UNDO_REVOKED, Instant.now()));
            matches.saveAndFlush(match); changed(match);
        }
        return response(match, principal.getUserId());
    }

    @Transactional
    public MatchHistoryResponse restore(DatingUserPrincipal principal, Long matchId) {
        Match match = lockedPair(matchId, principal.getUserId());
        if (match.getStatus() == MatchStatus.ACTIVE) return response(match, principal.getUserId());
        MatchHistoryResponse current = response(match, principal.getUserId());
        if (!current.canUndo()) throw new ConflictException(current.undoReason());
        match.setStatus(MatchStatus.ACTIVE); match.setEndedAt(null); match.setEndedBy(null);
        activities.saveAndFlush(new MatchActivity(match, actor(match, principal.getUserId()), MatchActivity.Kind.RESTORED, Instant.now()));
        matches.saveAndFlush(match); changed(match);
        return response(match, principal.getUserId());
    }

    // Use the same user-low -> user-high -> match lock order as Like and Block.
    private Match lockedPair(Long matchId, Long userId) {
        var pair = matches.findParticipants(matchId).orElseThrow(() -> new NotFoundException("Kết nối không tồn tại."));
        if (!pair.getLowId().equals(userId) && !pair.getHighId().equals(userId)) throw new NotFoundException("Kết nối không tồn tại.");
        users.findByIdForUpdate(pair.getLowId()).orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        users.findByIdForUpdate(pair.getHighId()).orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        return member(matchId, userId, true);
    }

    private Match member(Long id, Long userId, boolean lock) {
        Match match = (lock ? matches.findByIdForUpdate(id) : matches.findById(id))
                .orElseThrow(() -> new NotFoundException("Kết nối không tồn tại."));
        if (!match.getUserLow().getId().equals(userId) && !match.getUserHigh().getId().equals(userId))
            throw new NotFoundException("Kết nối không tồn tại.");
        return match;
    }

    private MatchHistoryResponse response(Match match, Long userId) {
        User other = other(match, userId);
        boolean available = match.getStatus() != MatchStatus.BLOCKED
                && other.getStatus() == AccountStatus.ACTIVE && actor(match, userId).getStatus() == AccountStatus.ACTIVE
                && !blocks.existsBetween(userId, other.getId());
        boolean mine = match.getEndedBy() != null && match.getEndedBy().getId().equals(userId);
        Instant until = null;
        String reason = "";
        if (!available) reason = "Kết nối này không khả dụng. Hoàn tác không thể bỏ qua việc chặn.";
        else if (match.getStatus() == MatchStatus.ACTIVE) reason = "Kết nối đang hoạt động.";
        else if (!mine) reason = "Chỉ người đã hủy kết nối mới có thể hoàn tác, khi người kia chưa hủy hoặc chặn.";
        else {
            MatchActivity last = activities.findFirstByMatch_IdOrderByIdDesc(match.getId()).orElse(null);
            if (last == null || last.getKind() != MatchActivity.Kind.UNMATCHED || !last.getActor().getId().equals(userId)) {
                reason = "Kết nối này không còn đủ điều kiện hoàn tác.";
            } else {
                until = last.getCreatedAt().plus(undoWindow);
                if (!Instant.now().isBefore(until)) reason = "Đã hết thời gian hoàn tác.";
            }
        }
        return new MatchHistoryResponse(match.getId(), other.getId(), match.getSource(), match.getStatus(),
                match.getCreatedAt(), match.getUpdatedAt(), match.getEndedAt(), mine, available,
                reason.isEmpty(), until, reason);
    }
    private User other(Match match, Long userId) { return match.getUserLow().getId().equals(userId) ? match.getUserHigh() : match.getUserLow(); }
    private User actor(Match match, Long userId) { return match.getUserLow().getId().equals(userId) ? match.getUserLow() : match.getUserHigh(); }
    private void changed(Match match) { events.publishEvent(new MatchStateChangedEvent(match.getId(), match.getUserLow().getId(), match.getUserHigh().getId(), match.getStatus())); }
    public record HistoryPage(List<MatchHistoryResponse> items, int page, boolean hasNext, long total, long undoWindowSeconds) { }
    public record ActivityResponse(Long id, MatchActivity.Kind kind, boolean byMe, Instant createdAt) { }
    public record ActivityPage(List<ActivityResponse> items, int page, boolean hasNext, Instant matchedAt) { }
}
