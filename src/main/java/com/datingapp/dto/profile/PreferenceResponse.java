package com.datingapp.dto.profile;

public record PreferenceResponse(
        Short minAge,
        Short maxAge,
        Short maxDistanceKm,
        String cityFilter,
        String genderFilter,
        boolean onlyWithPhoto,
        boolean hideOnlineStatus,
        boolean hideDistance,
        boolean allowStrangerMessages,
        boolean notifyLikes,
        boolean notifyMatches,
        boolean notifyMessages,
        boolean notifyCalls,
        boolean profilePaused
) {
}
