package com.datingapp.service;

import com.datingapp.dto.profile.OnboardingRequest;
import com.datingapp.dto.profile.ProfileQuestionsRequest;
import com.datingapp.entity.*;
import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.*;
import com.datingapp.security.DatingUserPrincipal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProfileExperienceServiceTest {
    @Mock UserRepository users;
    @Mock ProfileRepository profiles;
    @Mock UserPreferenceRepository preferences;
    @Mock ProfilePromptAnswerRepository answers;
    @Mock OnboardingProgressRepository progress;
    @Mock InteractionPolicy policy;
    @InjectMocks ProfileExperienceService service;
    final DatingUserPrincipal viewer = new DatingUserPrincipal(1L, "one@example.test", "hash", AccountStatus.ACTIVE);
    private User owner() {
        User user = new User("one@example.test", "hash"); ReflectionTestUtils.setField(user, "id", 1L); return user;
    }
    private Profile profile() { return new Profile(owner()); }
    private ProfileQuestionsRequest request(String key, String answer) {
        return new ProfileQuestionsRequest(List.of(new ProfileQuestionsRequest.Answer(key, answer)));
    }
    @Test void catalogHasStableKeysAndNoUserData() {
        assertThat(service.catalog()).hasSize(6).extracting("questionKey").doesNotHaveDuplicates();
        verifyNoInteractions(users, profiles, answers, progress);
    }
    @Test void rejectsMoreThanThreeQuestionsBeforeMutating() {
        var value = new ProfileQuestionsRequest.Answer("SMALL_JOY", "Một tách trà");
        assertThatThrownBy(() -> service.saveAnswers(viewer, new ProfileQuestionsRequest(List.of(value, value, value, value))))
                .isInstanceOf(BadRequestException.class);
        verifyNoInteractions(users, profiles, answers);
    }
    @Test void rejectsDuplicateAndUnknownQuestionsBeforeMutating() {
        var value = new ProfileQuestionsRequest.Answer("SMALL_JOY", "Một tách trà");
        assertThatThrownBy(() -> service.saveAnswers(viewer, new ProfileQuestionsRequest(List.of(value, value))))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.saveAnswers(viewer, request("MADE_UP", "abc"))).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(users, answers);
    }
    @Test void rejectsBlankLongAndUnsafeControlAnswersBeforeMutating() {
        for (String value : List.of("   ", "a".repeat(181), "hello\u0000")) {
            assertThatThrownBy(() -> service.saveAnswers(viewer, request("SMALL_JOY", value))).isInstanceOf(BadRequestException.class);
        }
        verifyNoInteractions(users, answers);
    }
    @Test void savesTrimmedAnswersUnderOwnerLockAndReleasesUniqueSlotsFirst() {
        User user = owner(); Profile profile = new Profile(user);
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(user));
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(profile));
        var stored = new ProfilePromptAnswer(profile, "SMALL_JOY", "Một tách trà", (short) 0);
        when(answers.findByProfile_UserIdOrderBySortOrderAsc(1L)).thenReturn(List.of(stored));
        assertThat(service.saveAnswers(viewer, request("SMALL_JOY", "  Một tách trà  ")).getFirst().answer()).isEqualTo("Một tách trà");
        var order = inOrder(users, answers);
        order.verify(users).findByIdForUpdate(1L); order.verify(answers).deleteByProfile_UserId(1L);
        order.verify(answers).flush();
        var captor = ArgumentCaptor.forClass(ProfilePromptAnswer.class); order.verify(answers).save(captor.capture());
        assertThat(captor.getValue().getAnswer()).isEqualTo("Một tách trà");
        order.verify(answers).flush();
    }
    @Test void emptyReplacementDeletesAllAnswersForOwnerOnly() {
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(owner()));
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(profile()));
        service.saveAnswers(viewer, new ProfileQuestionsRequest(List.of()));
        verify(answers).deleteByProfile_UserId(1L); verify(answers, never()).save(any());
    }
    @Test void creatingAnswersNeedsExistingProfile() {
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(owner()));
        when(profiles.findByUserId(1L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.saveAnswers(viewer, request("SMALL_JOY", "abc"))).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(answers);
    }
    @Test void publicAnswersEnforceVisibilityBeforeReadingAnyData() {
        doThrow(new NotFoundException("Không tìm thấy")).when(policy).assertProfileVisible(1L, 2L);
        assertThatThrownBy(() -> service.publicAnswers(viewer, 2L)).isInstanceOf(NotFoundException.class);
        verifyNoInteractions(profiles, answers);
    }
    @Test void newAccountCanSaveAndResumeBeforeProfileExists() {
        User user = owner();
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(user));
        when(profiles.findByUserId(1L)).thenReturn(Optional.empty());
        when(progress.findById(1L)).thenReturn(Optional.empty());
        var result = service.saveProgress(viewer, new OnboardingRequest((short) 1, false));
        assertThat(result.completed()).isFalse(); assertThat(result.checks().profile()).isFalse();
        var captor = ArgumentCaptor.forClass(OnboardingProgress.class); verify(progress).saveAndFlush(captor.capture());
        when(progress.findById(1L)).thenReturn(Optional.of(captor.getValue()));
        assertThat(service.getProgress(viewer).currentStep()).isEqualTo((short) 1);
    }
    @Test void incompleteSavedProgressWinsOverExistingProfileDefault() {
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(profile()));
        var saved = new OnboardingProgress(owner()); saved.setCurrentStep((short) 3);
        when(progress.findById(1L)).thenReturn(Optional.of(saved));
        var result = service.getProgress(viewer);
        assertThat(result.completed()).isFalse(); assertThat(result.currentStep()).isEqualTo((short) 3);
    }
    @Test void existingProfilesWithoutProgressAreReady() {
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(profile()));
        when(progress.findById(1L)).thenReturn(Optional.empty());
        assertThat(service.getProgress(viewer).completed()).isTrue();
    }
    @Test void finishingNeedsProfileButOptionalPhotoAndBioCanWait() {
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(owner()));
        when(profiles.findByUserId(1L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.saveProgress(viewer, new OnboardingRequest((short) 4, true))).isInstanceOf(BadRequestException.class);
        verify(progress, never()).saveAndFlush(any());
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(profile()));
        when(progress.findById(1L)).thenReturn(Optional.empty());
        var result = service.saveProgress(viewer, new OnboardingRequest((short) 4, true));
        assertThat(result.completed()).isTrue(); assertThat(result.checks().photo()).isFalse();
    }
    @Test void invalidStepCannotOverwriteProgress() {
        assertThatThrownBy(() -> service.saveProgress(viewer, new OnboardingRequest((short) 5, false))).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(users, profiles, progress);
    }
}
