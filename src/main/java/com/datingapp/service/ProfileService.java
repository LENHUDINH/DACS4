package com.datingapp.service;

import com.datingapp.dto.profile.InterestResponse;
import com.datingapp.dto.profile.PreferenceRequest;
import com.datingapp.dto.profile.PreferenceResponse;
import com.datingapp.dto.profile.ProfileImageResponse;
import com.datingapp.dto.profile.ProfileResponse;
import com.datingapp.dto.profile.ProfileUpsertRequest;
import com.datingapp.dto.profile.PublicProfileResponse;
import com.datingapp.entity.Interest;
import com.datingapp.entity.Profile;
import com.datingapp.entity.User;
import com.datingapp.entity.UserPreference;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.InterestRepository;
import com.datingapp.repository.ProfileRepository;
import com.datingapp.repository.UserPreferenceRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.util.AgeCalculator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
public class ProfileService {

    private static final Set<Short> ALLOWED_DISTANCES = Set.of((short) 5, (short) 10, (short) 20, (short) 50, (short) 100);

    private final UserRepository userRepository;
    private final ProfileRepository profileRepository;
    private final UserPreferenceRepository preferenceRepository;
    private final InterestRepository interestRepository;
    private final InteractionPolicy interactionPolicy;

    public ProfileService(UserRepository userRepository,
                          ProfileRepository profileRepository,
                          UserPreferenceRepository preferenceRepository,
                          InterestRepository interestRepository,
                          InteractionPolicy interactionPolicy) {
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.preferenceRepository = preferenceRepository;
        this.interestRepository = interestRepository;
        this.interactionPolicy = interactionPolicy;
    }

    @Transactional(readOnly = true)
    public ProfileResponse getMyProfile(DatingUserPrincipal principal) {
        Profile profile = profileRepository.findByUserId(principal.getUserId())
                .orElseThrow(() -> new NotFoundException("Bạn chưa tạo hồ sơ."));
        return toPrivateResponse(profile);
    }

    @Transactional
    public ProfileResponse saveMyProfile(DatingUserPrincipal principal, ProfileUpsertRequest request) {
        User user = userRepository.findById(principal.getUserId())
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        validateProfile(request);
        Profile profile = profileRepository.findByUserId(user.getId()).orElseGet(() -> new Profile(user));
        apply(profile, request);
        profileRepository.saveAndFlush(profile);
        return toPrivateResponse(profile);
    }

    @Transactional(readOnly = true)
    public PublicProfileResponse getPublicProfile(DatingUserPrincipal principal, Long userId) {
        interactionPolicy.assertProfileVisible(principal.getUserId(), userId);
        Profile profile = profileRepository.findByUserId(userId)
                .orElseThrow(() -> new NotFoundException("Hồ sơ không tồn tại."));
        return toPublicResponse(profile, null);
    }

    @Transactional(readOnly = true)
    public PreferenceResponse getPreferences(DatingUserPrincipal principal) {
        UserPreference preference = preferenceRepository.findByUserId(principal.getUserId())
                .orElseThrow(() -> new NotFoundException("Thiết lập tìm kiếm không tồn tại."));
        return toPreferenceResponse(preference);
    }

    @Transactional
    public PreferenceResponse savePreferences(DatingUserPrincipal principal, PreferenceRequest request) {
        User user = userRepository.findById(principal.getUserId())
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        short minAge = request.minAge() == null ? 18 : request.minAge();
        short maxAge = request.maxAge() == null ? 99 : request.maxAge();
        if (minAge > maxAge) {
            throw new BadRequestException("Tuổi tối thiểu không được lớn hơn tuổi tối đa.");
        }
        if (request.maxDistanceKm() != null && !ALLOWED_DISTANCES.contains(request.maxDistanceKm())) {
            throw new BadRequestException("Khoảng cách chỉ có thể là 5, 10, 20, 50 hoặc 100 km.");
        }
        UserPreference preference = preferenceRepository.findByUserId(user.getId())
                .orElseGet(() -> new UserPreference(user));
        preference.setMinAge(minAge);
        preference.setMaxAge(maxAge);
        preference.setMaxDistanceKm(request.maxDistanceKm());
        preference.setCityFilter(normalizeNullable(request.cityFilter()));
        // Each group is optional: null means "leave the stored value untouched".
        if (request.genderFilter() != null) {
            preference.setGenderFilter(normalizeNullable(request.genderFilter()));
        }
        if (request.onlyWithPhoto() != null) {
            preference.setOnlyWithPhoto(request.onlyWithPhoto());
        }
        if (request.hideOnlineStatus() != null) {
            preference.setHideOnlineStatus(request.hideOnlineStatus());
        }
        if (request.hideDistance() != null) {
            preference.setHideDistance(request.hideDistance());
        }
        if (request.allowStrangerMessages() != null) {
            preference.setAllowStrangerMessages(request.allowStrangerMessages());
        }
        if (request.notifyLikes() != null) {
            preference.setNotifyLikes(request.notifyLikes());
        }
        if (request.notifyMatches() != null) {
            preference.setNotifyMatches(request.notifyMatches());
        }
        if (request.notifyMessages() != null) {
            preference.setNotifyMessages(request.notifyMessages());
        }
        if (request.notifyCalls() != null) {
            preference.setNotifyCalls(request.notifyCalls());
        }
        if (request.profilePaused() != null) {
            preference.setProfilePaused(request.profilePaused());
        }
        preferenceRepository.saveAndFlush(preference);
        return toPreferenceResponse(preference);
    }

    @Transactional(readOnly = true)
    public List<InterestResponse> listInterests() {
        return interestRepository.findAllByOrderByNameAsc().stream()
                .map(interest -> new InterestResponse(interest.getId(), interest.getName()))
                .toList();
    }

    private void validateProfile(ProfileUpsertRequest request) {
        int age = AgeCalculator.ageAt(request.birthday(), LocalDate.now());
        if (age < 18 || age > 120) {
            throw new BadRequestException("Người dùng phải từ 18 đến 120 tuổi.");
        }
        if (request.heightCm() != null && (request.heightCm() < 50 || request.heightCm() > 300)) {
            throw new BadRequestException("Chiều cao phải từ 50 đến 300 cm.");
        }
        if (request.weightKg() != null
                && (request.weightKg().compareTo(BigDecimal.TEN) < 0
                || request.weightKg().compareTo(new BigDecimal("500.00")) > 0)) {
            throw new BadRequestException("Cân nặng phải từ 10 đến 500 kg.");
        }
        boolean hasLatitude = request.latitude() != null;
        boolean hasLongitude = request.longitude() != null;
        if (hasLatitude != hasLongitude) {
            throw new BadRequestException("Vĩ độ và kinh độ phải được gửi cùng nhau.");
        }
        if (hasLatitude != (request.locationSource() != null)) {
            throw new BadRequestException("Nguồn vị trí phải đi cùng tọa độ hoặc để trống hoàn toàn.");
        }
        if (request.interestIds() != null && request.interestIds().size() > 10) {
            throw new BadRequestException("Chỉ được chọn tối đa 10 sở thích.");
        }
    }

    private void apply(Profile profile, ProfileUpsertRequest request) {
        profile.setFullName(request.fullName().trim());
        profile.setBirthday(request.birthday());
        profile.setGender(request.gender());
        profile.setLookingFor(request.lookingFor());
        profile.setHeightCm(request.heightCm());
        profile.setWeightKg(request.weightKg());
        profile.setHometown(normalizeNullable(request.hometown()));
        profile.setCurrentCity(request.currentCity().trim());
        profile.setLatitude(request.latitude());
        profile.setLongitude(request.longitude());
        profile.setLocationSource(request.locationSource());
        profile.setLocationUpdatedAt(request.locationSource() == null ? null : Instant.now());
        profile.setBio(normalizeNullable(request.bio()));

        Set<Long> ids = request.interestIds() == null ? Set.of() : request.interestIds();
        List<Interest> interests = interestRepository.findAllById(ids);
        if (interests.size() != ids.size()) {
            throw new BadRequestException("Một hoặc nhiều sở thích không tồn tại.");
        }
        interests.sort(Comparator.comparing(Interest::getName, String.CASE_INSENSITIVE_ORDER));
        profile.setInterests(new LinkedHashSet<>(interests));
    }

    private ProfileResponse toPrivateResponse(Profile profile) {
        return new ProfileResponse(
                profile.getUserId(), profile.getFullName(), profile.getBirthday(),
                AgeCalculator.ageAt(profile.getBirthday(), LocalDate.now()), profile.getGender(),
                profile.getLookingFor(), profile.getHeightCm(), profile.getWeightKg(),
                profile.getHometown(), profile.getCurrentCity(), profile.getLatitude(), profile.getLongitude(),
                profile.getLocationSource(), profile.getBio(), toInterests(profile), toImages(profile, true),
                Boolean.TRUE.equals(profile.getVerified()));
    }

    public PublicProfileResponse toPublicResponse(Profile profile, BigDecimal distanceKm) {
        return new PublicProfileResponse(
                profile.getUserId(), profile.getFullName(), AgeCalculator.ageAt(profile.getBirthday(), LocalDate.now()),
                profile.getGender(), profile.getLookingFor(), profile.getHeightCm(), profile.getWeightKg(), profile.getHometown(),
                profile.getCurrentCity(), distanceKm, profile.getBio(), toInterests(profile), toImages(profile, false),
                Boolean.TRUE.equals(profile.getVerified()));
    }

    private PreferenceResponse toPreferenceResponse(UserPreference preference) {
        return new PreferenceResponse(preference.getMinAge(), preference.getMaxAge(),
                preference.getMaxDistanceKm(), preference.getCityFilter(), preference.getGenderFilter(),
                Boolean.TRUE.equals(preference.getOnlyWithPhoto()),
                Boolean.TRUE.equals(preference.getHideOnlineStatus()),
                Boolean.TRUE.equals(preference.getHideDistance()),
                Boolean.TRUE.equals(preference.getAllowStrangerMessages()),
                Boolean.TRUE.equals(preference.getNotifyLikes()),
                Boolean.TRUE.equals(preference.getNotifyMatches()),
                Boolean.TRUE.equals(preference.getNotifyMessages()),
                Boolean.TRUE.equals(preference.getNotifyCalls()),
                Boolean.TRUE.equals(preference.getProfilePaused()));
    }

    private List<InterestResponse> toInterests(Profile profile) {
        return profile.getInterests().stream()
                .map(interest -> new InterestResponse(interest.getId(), interest.getName()))
                .toList();
    }

    private List<ProfileImageResponse> toImages(Profile profile, boolean includeOwnerImageId) {
        return profile.getImages().stream()
                .sorted(Comparator.comparing(ProfileImage -> ProfileImage.getSortOrder()))
                .map(image -> new ProfileImageResponse(includeOwnerImageId ? image.getId() : null,
                        image.getMediaFile().getId(),
                        "/api/media/" + image.getMediaFile().getId(), image.getSortOrder()))
                .toList();
    }

    private String normalizeNullable(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
