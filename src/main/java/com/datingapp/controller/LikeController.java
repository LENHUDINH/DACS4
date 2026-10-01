package com.datingapp.controller;

import com.datingapp.dto.like.LikeResponse;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.LikeService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/likes")
public class LikeController {

    private final LikeService likeService;

    public LikeController(LikeService likeService) {
        this.likeService = likeService;
    }

    @PostMapping("/{userId}")
    @ResponseStatus(HttpStatus.OK)
    public LikeResponse like(@AuthenticationPrincipal DatingUserPrincipal principal,
                             @PathVariable Long userId) {
        return likeService.like(principal, userId);
    }

    /** People who liked me and have not matched yet. */
    @org.springframework.web.bind.annotation.GetMapping("/received")
    public java.util.List<com.datingapp.dto.like.LikedMeResponse> received(
            @AuthenticationPrincipal DatingUserPrincipal principal) {
        return likeService.received(principal);
    }
}
