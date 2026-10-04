package com.datingapp;

import com.datingapp.dto.profile.*;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.*;
import com.datingapp.exception.BadRequestException;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.ProfileExperienceService;
import com.datingapp.service.ProfileService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;

/** Creates only temporary fixtures in the guarded test schema; every test rolls back. */
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ContextConfiguration(initializers = IntegrationDatabaseGuard.class)
@Transactional
class ProfileExperienceDatabaseIT {
    @Autowired EntityManager em;
    @Autowired ProfileExperienceService experience;
    @Autowired ProfileService profiles;

    @Test void progressSurvivesProfileCreationAndCanCompleteWithoutOptionalAnswers() {
        var principal = newUser();
        assertThat(experience.getProgress(principal).completed()).isFalse();
        experience.saveProgress(principal, new OnboardingRequest((short) 1, false));
        createProfile(principal);
        experience.saveProgress(principal, new OnboardingRequest((short) 3, false));
        em.flush(); em.clear();
        var saved = experience.getProgress(principal);
        assertThat(saved.currentStep()).isEqualTo((short) 3);
        assertThat(saved.completed()).isFalse();
        assertThat(saved.checks().profile()).isTrue();
        assertThat(saved.checks().photo()).isFalse();
        experience.saveProgress(principal, new OnboardingRequest((short) 4, true));
        em.clear();
        assertThat(experience.getProgress(principal).completed()).isTrue();
    }

    @Test void answerReplacementReleasesUniqueSlotsAndInvalidInputPreservesSavedAnswers() {
        var principal = newUser(); createProfile(principal);
        var first = new ProfileQuestionsRequest.Answer("SMALL_JOY", "  Một tách cà phê  ");
        var second = new ProfileQuestionsRequest.Answer("PERFECT_WEEKEND", "Đi dạo cùng bạn bè");
        experience.saveAnswers(principal, new ProfileQuestionsRequest(List.of(first, second)));
        experience.saveAnswers(principal, new ProfileQuestionsRequest(List.of(second,
                new ProfileQuestionsRequest.Answer("SMALL_JOY", "Đọc sách"))));
        em.clear();
        assertThat(experience.myAnswers(principal)).extracting(ProfileQuestionResponse::answer)
                .containsExactly("Đi dạo cùng bạn bè", "Đọc sách");
        assertThatThrownBy(() -> experience.saveAnswers(principal,
                new ProfileQuestionsRequest(List.of(first, first)))).isInstanceOf(BadRequestException.class);
        assertThat(experience.myAnswers(principal)).extracting(ProfileQuestionResponse::answer)
                .containsExactly("Đi dạo cùng bạn bè", "Đọc sách");
        experience.saveAnswers(principal, new ProfileQuestionsRequest(List.of()));
        assertThat(experience.myAnswers(principal)).isEmpty();
    }

    private DatingUserPrincipal newUser() {
        var user = new User(UUID.randomUUID() + "@example.test", "hash");
        em.persist(user); em.flush();
        return new DatingUserPrincipal(user.getId(), user.getEmail(), "hash", AccountStatus.ACTIVE);
    }
    private void createProfile(DatingUserPrincipal principal) {
        profiles.saveMyProfile(principal, new ProfileUpsertRequest("Nguyễn An", LocalDate.of(2000, 1, 1),
                Gender.OTHER, LookingFor.ANY, null, null, null, "Huế", null, null, null, null, Set.of()));
    }
}
