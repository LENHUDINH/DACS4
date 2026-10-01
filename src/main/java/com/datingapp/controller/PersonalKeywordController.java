package com.datingapp.controller;

import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.PersonalKeywordService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/preferences/me/blocked-keywords")
public class PersonalKeywordController {
    private final PersonalKeywordService service;
    public PersonalKeywordController(PersonalKeywordService service) { this.service = service; }

    @GetMapping
    public List<String> list(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return service.list(principal.getUserId());
    }

    @PutMapping
    public List<String> save(@AuthenticationPrincipal DatingUserPrincipal principal,
                             @Valid @RequestBody KeywordsRequest request) {
        return service.save(principal.getUserId(), request.keywords());
    }

    public record KeywordsRequest(@NotNull @Size(max = 1000) String keywords) {}
}
