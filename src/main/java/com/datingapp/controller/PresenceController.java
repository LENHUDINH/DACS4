package com.datingapp.controller;

import com.datingapp.dto.presence.PresenceSnapshotResponse;
import com.datingapp.repository.MatchRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.websocket.PresenceService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Snapshot of which active-match counterparts are currently online. Live changes
 * still arrive on the STOMP {@code /user/queue/presence} destination.
 */
@RestController
@RequestMapping("/api/presence")
public class PresenceController {

    private final PresenceService presenceService;
    private final MatchRepository matchRepository;

    public PresenceController(PresenceService presenceService, MatchRepository matchRepository) {
        this.presenceService = presenceService;
        this.matchRepository = matchRepository;
    }

    @GetMapping("/matches")
    public PresenceSnapshotResponse matches(@AuthenticationPrincipal DatingUserPrincipal principal) {
        List<Long> online = matchRepository.findActiveCounterpartIds(principal.getUserId()).stream()
                .filter(presenceService::isOnline)
                .toList();
        return new PresenceSnapshotResponse(online);
    }
}
