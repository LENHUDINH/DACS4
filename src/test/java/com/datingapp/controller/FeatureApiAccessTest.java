package com.datingapp.controller;

import com.datingapp.config.SecurityConfig;
import com.datingapp.dto.profile.OnboardingRequest;
import com.datingapp.dto.profile.ProfileQuestionsRequest;
import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.exception.ConflictException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.security.CustomUserDetailsService;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.security.RateLimitService;
import com.datingapp.service.AccountSecurityService;
import com.datingapp.service.AuditService;
import com.datingapp.service.ChatMediaService;
import com.datingapp.service.ChatService;
import com.datingapp.service.ProfileExperienceService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Covers authentication, CSRF and nested DTO validation through the real HTTP security chain. */
@WebMvcTest({ProfileExperienceController.class, ChatController.class})
@Import(SecurityConfig.class)
class FeatureApiAccessTest {
    @Autowired MockMvc mvc;
    @MockitoBean CustomUserDetailsService users;
    @MockitoBean RateLimitService rateLimits;
    @MockitoBean AuditService audit;
    @MockitoBean AccountSecurityService accounts;
    @MockitoBean ProfileExperienceService experience;
    @MockitoBean ChatService chat;
    @MockitoBean ChatMediaService media;

    private final DatingUserPrincipal owner = new DatingUserPrincipal(7L, "member@example.test", "hash", AccountStatus.ACTIVE);

    @BeforeEach void allowNormalTraffic() {
        when(rateLimits.tryConsume(anyString(), anyInt(), any())).thenReturn(true);
    }

    @Test void anonymousVisitorsCannotReadNewAccountApis() throws Exception {
        for (String path : List.of("/api/profile/questions", "/api/profile/me/questions",
                "/api/profiles/8/questions", "/api/onboarding/me", "/api/messages/10/search?q=hello",
                "/api/messages/10/20/context", "/api/messages/10/icebreakers")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
        verifyNoInteractions(experience, chat, media);
    }

    @Test void authenticatedProfileAndProgressWritesRequireCsrf() throws Exception {
        mvc.perform(put("/api/profile/me/questions").with(user(owner))
                        .contentType("application/json").content("{\"answers\":[]}"))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/onboarding/me").with(user(owner))
                        .contentType("application/json").content("{\"currentStep\":2,\"completed\":false}"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(experience);
    }

    @Test void invalidNestedAnswersAndProgressNeverReachPersistence() throws Exception {
        for (String body : List.of("{\"answers\":null}", "{\"answers\":[null]}",
                "{\"answers\":[{\"questionKey\":\"SMALL_JOY\",\"answer\":\"   \"}]}",
                "{\"answers\":[{\"questionKey\":\"SMALL_JOY\",\"answer\":\"" + "a".repeat(181) + "\"}]}")) {
            mvc.perform(put("/api/profile/me/questions").with(user(owner)).with(csrf())
                            .contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        for (String body : List.of("{\"currentStep\":5,\"completed\":false}",
                "{\"currentStep\":2,\"completed\":null}")) {
            mvc.perform(put("/api/onboarding/me").with(user(owner)).with(csrf())
                            .contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        verifyNoInteractions(experience);
    }

    @Test void writesUseAuthenticatedOwnerEvenIfBodyContainsAnotherUserId() throws Exception {
        var expected = new ProfileQuestionsRequest(List.of(new ProfileQuestionsRequest.Answer("SMALL_JOY", "Một tách trà")));
        when(experience.saveAnswers(eq(owner), eq(expected))).thenReturn(List.of());
        mvc.perform(put("/api/profile/me/questions").with(user(owner)).with(csrf())
                        .contentType("application/json")
                        .content("{\"userId\":999,\"answers\":[{\"questionKey\":\"SMALL_JOY\",\"answer\":\"Một tách trà\"}]}"))
                .andExpect(status().isOk()).andExpect(content().json("[]"));
        verify(experience).saveAnswers(owner, expected);
        mvc.perform(put("/api/onboarding/me").with(user(owner)).with(csrf())
                        .contentType("application/json").content("{\"userId\":999,\"currentStep\":3,\"completed\":false}"))
                .andExpect(status().isOk());
        verify(experience).saveProgress(owner, new OnboardingRequest((short) 3, false));
    }

    @Test void matchAuthorizationFailuresBecomeHttpErrorsWithNoResults() throws Exception {
        when(chat.search(owner, 10L, "hello", 0, 12)).thenThrow(new NotFoundException("Match không tồn tại."));
        when(chat.context(owner, 10L, 20L)).thenThrow(new NotFoundException("Tin nhắn không tồn tại."));
        when(chat.icebreakers(owner, 10L)).thenThrow(new ConflictException("Match đã đóng."));
        mvc.perform(get("/api/messages/10/search").param("q", "hello").with(user(owner)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(jsonPath("$.items").doesNotExist());
        mvc.perform(get("/api/messages/10/20/context").with(user(owner)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.items").doesNotExist());
        mvc.perform(get("/api/messages/10/icebreakers").with(user(owner)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.suggestions").doesNotExist());
    }
}
