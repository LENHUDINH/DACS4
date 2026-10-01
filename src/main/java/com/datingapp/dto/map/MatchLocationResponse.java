package com.datingapp.dto.map;

/**
 * Approximate locations for a match. Coordinates are snapped to a coarse grid and
 * always paired with a radius, so the UI can only draw an area, never a home address.
 */
public record MatchLocationResponse(
        Long matchId,
        Long otherUserId,
        String otherName,
        Double myLatitude,
        Double myLongitude,
        Double otherLatitude,
        Double otherLongitude,
        Double radiusKm,
        Double distanceKm,
        boolean hasMyLocation,
        boolean hasOtherLocation,
        boolean distanceHidden
) {
}
