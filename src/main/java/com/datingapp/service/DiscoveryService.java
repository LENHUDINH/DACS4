package com.datingapp.service;

import com.datingapp.dto.discovery.DiscoveryCardResponse;
import com.datingapp.dto.discovery.DiscoveryResponse;
import com.datingapp.entity.Match;
import com.datingapp.entity.Profile;
import com.datingapp.entity.UserPreference;
import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.entity.enums.Gender;
import com.datingapp.entity.enums.LookingFor;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.BlockRepository;
import com.datingapp.repository.LikeRepository;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.ProfileRepository;
import com.datingapp.repository.UserPreferenceRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.util.AgeCalculator;
import com.datingapp.util.DistanceCalculator;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.Instant;
import java.time.Duration;
import com.datingapp.repository.InterestRepository;
import com.datingapp.websocket.PresenceService;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class DiscoveryService {

    private static final int DEFAULT_SIZE = 20;
    private static final int MAX_SIZE = 50;
    private static final int CANDIDATE_BATCH_SIZE = 100;

    private final ProfileRepository profileRepository;
    private final UserPreferenceRepository preferenceRepository;
    private final BlockRepository blockRepository;
    private final LikeRepository likeRepository;
    private final MatchRepository matchRepository;
    private final ProfileService profileService;
    private final InterestRepository interestRepository;
    private final PresenceService presenceService;

    public DiscoveryService(ProfileRepository profileRepository,
                            UserPreferenceRepository preferenceRepository,
                            BlockRepository blockRepository,
                            LikeRepository likeRepository,
                            MatchRepository matchRepository,
                            ProfileService profileService, InterestRepository interestRepository,
                            PresenceService presenceService) {
        this.profileRepository = profileRepository;
        this.preferenceRepository = preferenceRepository;
        this.blockRepository = blockRepository;
        this.likeRepository = likeRepository;
        this.matchRepository = matchRepository;
        this.profileService = profileService;
        this.interestRepository = interestRepository;
        this.presenceService = presenceService;
    }

    @Transactional(readOnly = true)
    public DiscoveryResponse discover(DatingUserPrincipal principal,
                                      Gender requestedGender,
                                      Integer requestedMinAge,
                                      Integer requestedMaxAge,
                                      Integer requestedDistanceKm,
                                      String requestedCity,
                                      Integer requestedPage,
                                      Integer requestedSize,
                                      List<Long> requestedInterestIds,
                                      Integer activeWithinHours) {
        Set<Long> interestIds = validateInterests(requestedInterestIds);
        if (activeWithinHours != null && !Set.of(24, 72, 168).contains(activeWithinHours)) {
            throw new BadRequestException("Khoảng hoạt động phải là 24, 72 hoặc 168 giờ.");
        }
        Instant activeSince = activeWithinHours == null ? null : Instant.now().minus(Duration.ofHours(activeWithinHours));
        Long userId = principal.getUserId();
        Profile viewer = profileRepository.findByUserId(userId)
                .orElseThrow(() -> new NotFoundException("Hãy hoàn thiện hồ sơ trước khi khám phá."));
        UserPreference preference = preferenceRepository.findByUserId(userId)
                .orElseThrow(() -> new NotFoundException("Thiết lập tìm kiếm không tồn tại."));

        int page = requestedPage == null || requestedPage < 0 ? 0 : requestedPage;
        int size = requestedSize == null ? DEFAULT_SIZE : Math.min(Math.max(requestedSize, 1), MAX_SIZE);
        int minAge = requestedMinAge == null ? preference.getMinAge() : requestedMinAge;
        int maxAge = requestedMaxAge == null ? preference.getMaxAge() : requestedMaxAge;
        Integer maxDistance = requestedDistanceKm != null
                ? requestedDistanceKm
                : preference.getMaxDistanceKm() == null ? null : preference.getMaxDistanceKm().intValue();
        String city = normalize(requestedCity == null ? preference.getCityFilter() : requestedCity);
        validateFilters(minAge, maxAge, maxDistance);
        if (maxDistance != null && (viewer.getLatitude() == null || viewer.getLongitude() == null)) {
            throw new BadRequestException("Hãy cập nhật vị trí trước khi lọc theo khoảng cách.");
        }

        LocalDate today = LocalDate.now();
        LocalDate birthdayFrom = today.minusYears(maxAge + 1L).plusDays(1);
        LocalDate birthdayTo = today.minusYears(minAge);
        Gender candidateGender = requestedGender != null ? requestedGender : genderFromLookingFor(viewer.getLookingFor());
        Set<Long> blockedIds = blockRepository.findAllByBlocker_IdOrBlocked_Id(userId, userId).stream()
                .map(block -> block.getBlocker().getId().equals(userId)
                        ? block.getBlocked().getId() : block.getBlocker().getId())
                .collect(Collectors.toSet());
        Set<Long> matchedIds = new HashSet<>();
        for (Match match : matchRepository.findAllForUser(userId)) {
            Long otherId = match.getUserLow().getId().equals(userId)
                    ? match.getUserHigh().getId() : match.getUserLow().getId();
            matchedIds.add(otherId);
        }

        int viewerAge = AgeCalculator.ageAt(viewer.getBirthday(), today);
        long requestedOffset = (long) page * size;
        long eligibleCount = 0;
        List<EligibleCandidate> selected = new ArrayList<>(size + 1);
        // Keep filtering before pagination, but stop as soon as this page and its
        // look-ahead item are known. Build responses only for returned cards.
        for (int batch = 0; selected.size() <= size; batch++) {
            List<Profile> candidates = profileRepository.findDiscoveryCandidates(
                    userId, AccountStatus.ACTIVE, candidateGender, birthdayFrom, birthdayTo, city,
                    PageRequest.of(batch, CANDIDATE_BATCH_SIZE));
            if (candidates.isEmpty()) break;
            Set<Long> candidateIds = candidates.stream().map(Profile::getUserId).collect(Collectors.toSet());
            Map<Long, UserPreference> candidatePreferences = preferenceRepository.findAllByUserIdIn(candidateIds).stream()
                    .collect(Collectors.toMap(UserPreference::getUserId, candidatePreference -> candidatePreference));
            for (Profile candidate : candidates) {
                UserPreference candidatePreference = candidatePreferences.get(candidate.getUserId());
                if (blockedIds.contains(candidate.getUserId()) || matchedIds.contains(candidate.getUserId())
                        || !compatible(viewer, candidate, viewerAge, candidatePreference)
                        || !recentlyActive(candidate, candidatePreference, activeSince)
                        || (!interestIds.isEmpty() && candidate.getInterests().stream()
                        .noneMatch(interest -> interestIds.contains(interest.getId())))) {
                    continue;
                }
                EligibleCandidate eligible = eligibleCandidate(viewer, candidate, maxDistance, candidatePreference);
                if (eligible == null || eligibleCount++ < requestedOffset) continue;
                selected.add(eligible);
                if (selected.size() > size) break;
            }
            if (candidates.size() < CANDIDATE_BATCH_SIZE) break;
        }
        boolean hasNext = selected.size() > size;
        List<EligibleCandidate> visible = selected.subList(0, Math.min(size, selected.size()));
        Set<Long> visibleIds = visible.stream().map(candidate -> candidate.profile().getUserId()).collect(Collectors.toSet());
        Set<Long> likedIds = visibleIds.isEmpty() ? Set.of()
                : likeRepository.findAllByLiker_IdAndLiked_IdIn(userId, visibleIds).stream()
                .map(like -> like.getLiked().getId()).collect(Collectors.toSet());
        List<DiscoveryCardResponse> items = visible.stream()
                .map(candidate -> new DiscoveryCardResponse(
                        profileService.toPublicResponse(candidate.profile(), candidate.distanceKm()),
                        likedIds.contains(candidate.profile().getUserId()), null))
                .toList();
        return new DiscoveryResponse(items, page, size, hasNext);
    }

    private Set<Long> validateInterests(List<Long> requested) {
        if (requested == null || requested.isEmpty()) return Set.of();
        if (requested.size() > 10 || requested.stream().anyMatch(id -> id == null || id <= 0)) {
            throw new BadRequestException("Chọn tối đa 10 sở thích hợp lệ.");
        }
        Set<Long> ids = new HashSet<>(requested);
        if (interestRepository.findAllById(ids).size() != ids.size()) {
            throw new BadRequestException("Sở thích đã chọn không tồn tại.");
        }
        return ids;
    }

    private boolean recentlyActive(Profile candidate, UserPreference preferences, Instant since) {
        if (since == null) return true;
        // An activity filter must not reveal the status of someone who opted out.
        if (preferences == null || Boolean.TRUE.equals(preferences.getHideOnlineStatus())) return false;
        Instant lastSeen = candidate.getUser().getLastSeenAt();
        return presenceService.isOnline(candidate.getUserId()) || (lastSeen != null && !lastSeen.isBefore(since));
    }

    private EligibleCandidate eligibleCandidate(Profile viewer, Profile candidate, Integer maxDistance,
                                                 UserPreference candidatePreference) {
        BigDecimal distance = null;
        if (viewer.getLatitude() != null && viewer.getLongitude() != null
                && candidate.getLatitude() != null && candidate.getLongitude() != null) {
            distance = DistanceCalculator.haversineKm(viewer.getLatitude(), viewer.getLongitude(),
                    candidate.getLatitude(), candidate.getLongitude());
            if (maxDistance != null && distance.compareTo(BigDecimal.valueOf(maxDistance)) > 0) {
                return null;
            }
            Short counterpartDistance = candidatePreference.getMaxDistanceKm();
            if (counterpartDistance != null
                    && distance.compareTo(BigDecimal.valueOf(counterpartDistance)) > 0) {
                return null;
            }
            distance = distance.setScale(1, RoundingMode.HALF_UP);
        } else if (maxDistance != null || candidatePreference.getMaxDistanceKm() != null) {
            return null;
        }
        return new EligibleCandidate(candidate,
                Boolean.TRUE.equals(candidatePreference.getHideDistance()) ? null : distance);
    }

    private record EligibleCandidate(Profile profile, BigDecimal distanceKm) { }

    private boolean compatible(Profile viewer, Profile candidate, int viewerAge,
                               UserPreference candidatePreference) {
        if (candidatePreference == null || Boolean.TRUE.equals(candidatePreference.getProfilePaused())) {
            return false;
        }
        return accepts(viewer.getLookingFor(), candidate.getGender())
                && accepts(candidate.getLookingFor(), viewer.getGender())
                && viewerAge >= candidatePreference.getMinAge()
                && viewerAge <= candidatePreference.getMaxAge()
                && cityAccepts(candidatePreference.getCityFilter(), viewer.getCurrentCity());
    }

    private boolean cityAccepts(String filter, String city) {
        return filter == null || filter.isBlank() || filter.equalsIgnoreCase(city);
    }

    private boolean accepts(LookingFor lookingFor, Gender gender) {
        return lookingFor == LookingFor.ANY || lookingFor.name().equals(gender.name());
    }

    private Gender genderFromLookingFor(LookingFor lookingFor) {
        if (lookingFor == LookingFor.MALE) {
            return Gender.MALE;
        }
        if (lookingFor == LookingFor.FEMALE) {
            return Gender.FEMALE;
        }
        if (lookingFor == LookingFor.OTHER) {
            return Gender.OTHER;
        }
        return null;
    }

    private void validateFilters(int minAge, int maxAge, Integer maxDistance) {
        if (minAge < 18 || maxAge > 120 || minAge > maxAge) {
            throw new BadRequestException("Bộ lọc tuổi phải nằm trong khoảng 18 đến 120.");
        }
        if (maxDistance != null && !Set.of(5, 10, 20, 50, 100).contains(maxDistance)) {
            throw new BadRequestException("Khoảng cách chỉ có thể là 5, 10, 20, 50 hoặc 100 km.");
        }
    }

    private String normalize(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}
