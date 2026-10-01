package com.datingapp.controller;

import com.datingapp.dto.match.MatchResponse;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.MatchLifecycleService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import com.datingapp.dto.match.MatchHistoryResponse;
import com.datingapp.entity.enums.MatchStatus;
import com.datingapp.entity.enums.MatchSource;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/matches")
public class MatchController {

    private final MatchLifecycleService matchLifecycleService;
    private final com.datingapp.service.MatchLocationService matchLocationService;

    public MatchController(MatchLifecycleService matchLifecycleService,
                           com.datingapp.service.MatchLocationService matchLocationService) {
        this.matchLifecycleService = matchLifecycleService;
        this.matchLocationService = matchLocationService;
    }

    @GetMapping
    public List<MatchResponse> list(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return matchLifecycleService.listActive(principal);
    }

    @GetMapping("/{matchId}/location")
    public com.datingapp.dto.map.MatchLocationResponse location(@AuthenticationPrincipal DatingUserPrincipal principal,
                                                                @PathVariable Long matchId) {
        return matchLocationService.locationFor(principal, matchId);
    }

    @GetMapping("/history")
    public MatchLifecycleService.HistoryPage history(@AuthenticationPrincipal DatingUserPrincipal principal,
            @RequestParam(required = false) MatchStatus status, @RequestParam(required = false) MatchSource source,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "12") int size) {
        return matchLifecycleService.history(principal, status, source, page, size);
    }

    @GetMapping("/{matchId}/activities")
    public MatchLifecycleService.ActivityPage activities(@AuthenticationPrincipal DatingUserPrincipal principal,
            @PathVariable Long matchId, @RequestParam(defaultValue = "0") int page) {
        return matchLifecycleService.activities(principal, matchId, page);
    }

    @PostMapping("/{matchId}/restore")
    public MatchHistoryResponse restore(@AuthenticationPrincipal DatingUserPrincipal principal, @PathVariable Long matchId) {
        return matchLifecycleService.restore(principal, matchId);
    }

    @DeleteMapping("/{matchId}")
    @ResponseStatus(HttpStatus.OK)
    public MatchHistoryResponse unmatch(@AuthenticationPrincipal DatingUserPrincipal principal,
                                 @PathVariable Long matchId) {
        return matchLifecycleService.unmatch(principal, matchId);
    }
}
