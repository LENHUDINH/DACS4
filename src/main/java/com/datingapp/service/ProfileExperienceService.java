package com.datingapp.service;

import com.datingapp.dto.profile.*;
import com.datingapp.entity.*;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.*;
import com.datingapp.security.DatingUserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
public class ProfileExperienceService {
    private static final Map<String, String> QUESTIONS;
    static {
        var catalog = new LinkedHashMap<String, String>();
        catalog.put("PERFECT_WEEKEND", "Cuối tuần lý tưởng của mình là…");
        catalog.put("SMALL_JOY", "Điều nhỏ bé khiến mình vui…");
        catalog.put("FIRST_DATE", "Buổi hẹn đầu mình muốn…");
        catalog.put("LEARN_TOGETHER", "Mình muốn cùng bạn học…");
        catalog.put("FAVORITE_STORY", "Một câu chuyện mình có thể kể mãi…");
        catalog.put("MY_VALUES", "Điều mình trân trọng trong một kết nối…");
        QUESTIONS = Collections.unmodifiableMap(catalog);
    }
    private final UserRepository users;
    private final ProfileRepository profiles;
    private final UserPreferenceRepository preferences;
    private final ProfilePromptAnswerRepository answers;
    private final OnboardingProgressRepository progress;
    private final InteractionPolicy policy;
    public ProfileExperienceService(UserRepository users, ProfileRepository profiles,
                                    UserPreferenceRepository preferences, ProfilePromptAnswerRepository answers,
                                    OnboardingProgressRepository progress, InteractionPolicy policy) {
        this.users = users; this.profiles = profiles; this.preferences = preferences;
        this.answers = answers; this.progress = progress; this.policy = policy;
    }
    public List<ProfileQuestionResponse> catalog() {
        return QUESTIONS.entrySet().stream().map(e -> new ProfileQuestionResponse(e.getKey(), e.getValue(), null)).toList();
    }
    @Transactional(readOnly = true)
    public List<ProfileQuestionResponse> myAnswers(DatingUserPrincipal principal) { return readAnswers(principal.getUserId()); }
    @Transactional(readOnly = true)
    public List<ProfileQuestionResponse> publicAnswers(DatingUserPrincipal principal, Long userId) {
        policy.assertProfileVisible(principal.getUserId(), userId);
        if (!profiles.existsById(userId)) throw new NotFoundException("Hồ sơ không tồn tại.");
        return readAnswers(userId);
    }
    private List<ProfileQuestionResponse> readAnswers(Long userId) {
        return answers.findByProfile_UserIdOrderBySortOrderAsc(userId).stream()
                .map(a -> new ProfileQuestionResponse(a.getQuestionKey(), QUESTIONS.get(a.getQuestionKey()), a.getAnswer())).toList();
    }
    @Transactional
    public List<ProfileQuestionResponse> saveAnswers(DatingUserPrincipal principal, ProfileQuestionsRequest request) {
        // Validate the whole replacement before removing any stored answers.
        if (request == null || request.answers() == null || request.answers().size() > 3)
            throw new BadRequestException("Chỉ được chọn tối đa 3 câu hỏi.");
        var keys = new HashSet<String>();
        for (var answer : request.answers()) {
            if (answer == null || !QUESTIONS.containsKey(answer.questionKey()) || !keys.add(answer.questionKey()))
                throw new BadRequestException("Câu hỏi không hợp lệ hoặc bị trùng.");
            if (answer.answer() == null || answer.answer().isBlank() || answer.answer().length() > 180)
                throw new BadRequestException("Câu trả lời cần từ 1 đến 180 ký tự.");
            if (answer.answer().codePoints().anyMatch(c -> Character.isISOControl(c) && c != '\n' && c != '\r' && c != '\t'))
                throw new BadRequestException("Câu trả lời chứa ký tự không hợp lệ.");
        }
        lockUser(principal.getUserId());
        Profile profile = profiles.findByUserId(principal.getUserId())
                .orElseThrow(() -> new BadRequestException("Hãy lưu thông tin cơ bản trước khi thêm câu hỏi."));
        answers.deleteByProfile_UserId(principal.getUserId());
        answers.flush(); // Release the old unique question slots before inserting replacements.
        short index = 0;
        for (var answer : request.answers())
            answers.save(new ProfilePromptAnswer(profile, answer.questionKey(), answer.answer().strip(), index++));
        answers.flush();
        return readAnswers(principal.getUserId());
    }
    @Transactional(readOnly = true)
    public OnboardingResponse getProgress(DatingUserPrincipal principal) {
        Profile profile = profiles.findByUserId(principal.getUserId()).orElse(null);
        var saved = progress.findById(principal.getUserId()).orElse(null);
        // Existing profiles are left ready; new onboarding creates its progress before creating a profile.
        return response(principal.getUserId(), profile, saved == null ? (short) 1 : saved.getCurrentStep(),
                saved == null ? profile != null : saved.isCompleted());
    }
    @Transactional
    public OnboardingResponse saveProgress(DatingUserPrincipal principal, OnboardingRequest request) {
        if (request == null || request.currentStep() == null || request.currentStep() < 1 || request.currentStep() > 4 || request.completed() == null)
            throw new BadRequestException("Bước hướng dẫn không hợp lệ.");
        User user = lockUser(principal.getUserId());
        Profile profile = profiles.findByUserId(principal.getUserId()).orElse(null);
        if (request.completed() && profile == null) throw new BadRequestException("Hãy lưu thông tin cơ bản trước khi hoàn tất.");
        var saved = progress.findById(user.getId()).orElseGet(() -> new OnboardingProgress(user));
        saved.setCurrentStep(request.currentStep()); saved.setCompleted(request.completed());
        progress.saveAndFlush(saved);
        return response(user.getId(), profile, saved.getCurrentStep(), saved.isCompleted());
    }
    private User lockUser(Long id) {
        return users.findByIdForUpdate(id).orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
    }
    private OnboardingResponse response(Long userId, Profile profile, short step, boolean completed) {
        return new OnboardingResponse(step, completed, new OnboardingResponse.Checks(profile != null,
                profile != null && !profile.getImages().isEmpty(), profile != null && profile.getBio() != null && !profile.getBio().isBlank(),
                profile != null && !profile.getInterests().isEmpty(), preferences.existsById(userId)));
    }
}
