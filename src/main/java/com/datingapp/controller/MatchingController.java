package com.datingapp.controller;

import com.datingapp.dto.matching.MatchingStatusResponse;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.websocket.MatchingCoordinator;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/matching")
public class MatchingController {

    private final MatchingCoordinator matchingCoordinator;

    public MatchingController(MatchingCoordinator matchingCoordinator) {
        this.matchingCoordinator = matchingCoordinator;
    }

    @PostMapping("/start")
    public MatchingStatusResponse start(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return matchingCoordinator.start(principal);
    }

    @PostMapping("/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@AuthenticationPrincipal DatingUserPrincipal principal) {
        matchingCoordinator.cancel(principal);
    }

    @GetMapping("/status")
    public MatchingStatusResponse status(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return matchingCoordinator.status(principal);
    }
}
