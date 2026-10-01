package com.datingapp.service;

import com.datingapp.entity.Match;
import com.datingapp.entity.Profile;
import com.datingapp.entity.UserPreference;
import com.datingapp.entity.enums.CallStatus;
import com.datingapp.repository.CallRepository;
import com.datingapp.repository.BlockRepository;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.ProfileRepository;
import com.datingapp.repository.UserPreferenceRepository;
import com.datingapp.util.AgeCalculator;
import com.datingapp.util.DistanceCalculator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Set;

@Service
public class RandomMatchEligibility {

    private static final Set<CallStatus> BUSY_CALL_STATUSES =
            EnumSet.of(CallStatus.RINGING, CallStatus.CONNECTING, CallStatus.ACTIVE);

    private final ProfileRepository profileRepository;
    private final UserPreferenceRepository preferenceRepository;
    private final CallRepository callRepository;
    private final BlockRepository blockRepository;
    private final MatchRepository matchRepository;

    public RandomMatchEligibility(ProfileRepository profileRepository,
                                  UserPreferenceRepository preferenceRepository,
                                  CallRepository callRepository,
                                  BlockRepository blockRepository,
                                  MatchRepository matchRepository) {
        this.profileRepository = profileRepository;
        this.preferenceRepository = preferenceRepository;
        this.callRepository = callRepository;
        this.blockRepository = blockRepository;
        this.matchRepository = matchRepository;
    }

    @Transactional(readOnly = true)
    public boolean canPair(Long firstId, Long secondId) {
        if (firstId.equals(secondId) || blockRepository.existsBetween(firstId, secondId)
                || matchRepository.findByCanonicalPair(Math.min(firstId, secondId), Math.max(firstId, secondId)).isPresent()) {
            return false;
        }
        if (!callRepository.findActiveForUser(firstId, BUSY_CALL_STATUSES).isEmpty()
                || !callRepository.findActiveForUser(secondId, BUSY_CALL_STATUSES).isEmpty()) {
            return false;
        }
        Profile first = profileRepository.findByUserId(firstId).orElse(null);
        Profile second = profileRepository.findByUserId(secondId).orElse(null);
        UserPreference firstPreferences = preferenceRepository.findByUserId(firstId).orElse(null);
        UserPreference secondPreferences = preferenceRepository.findByUserId(secondId).orElse(null);
        if (first == null || second == null || firstPreferences == null || secondPreferences == null
                || first.getImages().isEmpty() || second.getImages().isEmpty()) {
            return false;
        }
        LocalDate today = LocalDate.now();
        int firstAge = AgeCalculator.ageAt(first.getBirthday(), today);
        int secondAge = AgeCalculator.ageAt(second.getBirthday(), today);
        if (!accepts(first.getLookingFor(), second.getGender())
                || !accepts(second.getLookingFor(), first.getGender())
                || secondAge < firstPreferences.getMinAge() || secondAge > firstPreferences.getMaxAge()
                || firstAge < secondPreferences.getMinAge() || firstAge > secondPreferences.getMaxAge()) {
            return false;
        }
        if (!cityAccepts(firstPreferences.getCityFilter(), second.getCurrentCity())
                || !cityAccepts(secondPreferences.getCityFilter(), first.getCurrentCity())) {
            return false;
        }
        return distanceAccepts(first, second, firstPreferences.getMaxDistanceKm())
                && distanceAccepts(first, second, secondPreferences.getMaxDistanceKm());
    }

    @Transactional(readOnly = true)
    public boolean isReady(Long userId) {
        Profile profile = profileRepository.findByUserId(userId).orElse(null);
        return profile != null && !profile.getImages().isEmpty()
                && preferenceRepository.findByUserId(userId).isPresent();
    }

    private boolean accepts(com.datingapp.entity.enums.LookingFor lookingFor,
                            com.datingapp.entity.enums.Gender gender) {
        return lookingFor == com.datingapp.entity.enums.LookingFor.ANY
                || lookingFor.name().equals(gender.name());
    }

    private boolean cityAccepts(String filter, String city) {
        return filter == null || filter.isBlank() || filter.equalsIgnoreCase(city);
    }

    private boolean distanceAccepts(Profile first, Profile second, Short maxDistanceKm) {
        if (maxDistanceKm == null) {
            return true;
        }
        if (first.getLatitude() == null || first.getLongitude() == null
                || second.getLatitude() == null || second.getLongitude() == null) {
            return false;
        }
        BigDecimal distance = DistanceCalculator.haversineKm(first.getLatitude(), first.getLongitude(),
                second.getLatitude(), second.getLongitude());
        return distance.compareTo(BigDecimal.valueOf(maxDistanceKm)) <= 0;
    }
}
