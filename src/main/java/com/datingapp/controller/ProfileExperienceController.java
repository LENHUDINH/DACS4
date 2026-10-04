package com.datingapp.controller;
import com.datingapp.dto.profile.*;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.ProfileExperienceService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;
@RestController @RequestMapping("/api")
public class ProfileExperienceController {
    private final ProfileExperienceService service;
    public ProfileExperienceController(ProfileExperienceService service) { this.service = service; }
    @GetMapping("/profile/questions") public List<ProfileQuestionResponse> catalog() { return service.catalog(); }
    @GetMapping("/profile/me/questions") public List<ProfileQuestionResponse> myAnswers(@AuthenticationPrincipal DatingUserPrincipal principal) { return service.myAnswers(principal); }
    @PutMapping("/profile/me/questions") public List<ProfileQuestionResponse> saveAnswers(@AuthenticationPrincipal DatingUserPrincipal principal, @Valid @RequestBody ProfileQuestionsRequest request) { return service.saveAnswers(principal, request); }
    @GetMapping("/profiles/{userId}/questions") public List<ProfileQuestionResponse> publicAnswers(@AuthenticationPrincipal DatingUserPrincipal principal, @PathVariable Long userId) { return service.publicAnswers(principal, userId); }
    @GetMapping("/onboarding/me") public OnboardingResponse progress(@AuthenticationPrincipal DatingUserPrincipal principal) { return service.getProgress(principal); }
    @PutMapping("/onboarding/me") public OnboardingResponse saveProgress(@AuthenticationPrincipal DatingUserPrincipal principal, @Valid @RequestBody OnboardingRequest request) { return service.saveProgress(principal, request); }
}
