package com.datingapp.service;

import com.datingapp.dto.map.MatchLocationResponse;
import com.datingapp.entity.Match;
import com.datingapp.entity.Profile;
import com.datingapp.repository.ProfileRepository;
import com.datingapp.repository.UserPreferenceRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.util.DistanceCalculator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Produces privacy-preserving locations for the distance map.
 *
 * <p>Coordinates are snapped to a ~1 km grid and returned together with a radius, so the
 * client draws an area rather than a precise point. A user who enabled "hide exact
 * distance" keeps their distance hidden and gets a much wider area.
 */
@Service
public class MatchLocationService {

    /** ~1.1 km at the equator: coarse enough that a street cannot be identified. */
    private static final double FUZZ_GRID = 0.01d;
    private static final double DEFAULT_RADIUS_KM = 1.2d;
    private static final double HIDDEN_RADIUS_KM = 9d;

    private final InteractionPolicy interactionPolicy;
    private final ProfileRepository profileRepository;
    private final UserPreferenceRepository preferenceRepository;

    public MatchLocationService(InteractionPolicy interactionPolicy,
                                ProfileRepository profileRepository,
                                UserPreferenceRepository preferenceRepository) {
        this.interactionPolicy = interactionPolicy;
        this.profileRepository = profileRepository;
        this.preferenceRepository = preferenceRepository;
    }

    @Transactional(readOnly = true)
    public MatchLocationResponse locationFor(DatingUserPrincipal principal, Long matchId) {
        Match match = interactionPolicy.requireActiveMatch(matchId, principal.getUserId());
        Long myId = principal.getUserId();
        Long otherId = match.getUserLow().getId().equals(myId)
                ? match.getUserHigh().getId() : match.getUserLow().getId();

        Profile mine = profileRepository.findByUserId(myId).orElse(null);
        Profile other = profileRepository.findByUserId(otherId).orElse(null);

        BigDecimal myLat = mine == null ? null : mine.getLatitude();
        BigDecimal myLng = mine == null ? null : mine.getLongitude();
        BigDecimal otherLat = other == null ? null : other.getLatitude();
        BigDecimal otherLng = other == null ? null : other.getLongitude();

        boolean hasMyLocation = myLat != null && myLng != null;
        boolean hasOtherLocation = otherLat != null && otherLng != null;

        // "Hide exact distance" is the other person's setting and always wins.
        boolean distanceHidden = preferenceRepository.findByUserId(otherId)
                .map(preference -> Boolean.TRUE.equals(preference.getHideDistance()))
                .orElse(false);

        Double distanceKm = null;
        if (hasMyLocation && hasOtherLocation) {
            distanceKm = DistanceCalculator.haversineKm(myLat, myLng, otherLat, otherLng)
                    .setScale(1, RoundingMode.HALF_UP).doubleValue();
        }

        double radius = distanceHidden ? HIDDEN_RADIUS_KM : DEFAULT_RADIUS_KM;
        return new MatchLocationResponse(
                match.getId(), otherId,
                other == null ? null : other.getFullName(),
                snap(myLat), snap(myLng),
                snap(otherLat), snap(otherLng),
                radius,
                distanceHidden ? null : distanceKm,
                hasMyLocation, hasOtherLocation, distanceHidden);
    }

    /** Rounds a coordinate onto the coarse grid, never returning a precise address. */
    private Double snap(BigDecimal value) {
        if (value == null) {
            return null;
        }
        return Math.round(value.doubleValue() / FUZZ_GRID) * FUZZ_GRID;
    }
}
