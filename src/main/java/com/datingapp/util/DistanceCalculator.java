package com.datingapp.util;

import java.math.BigDecimal;

public final class DistanceCalculator {

    private static final double EARTH_RADIUS_KM = 6371.0088d;

    private DistanceCalculator() {
    }

    public static BigDecimal haversineKm(BigDecimal latitudeOne, BigDecimal longitudeOne,
                                         BigDecimal latitudeTwo, BigDecimal longitudeTwo) {
        double latOne = Math.toRadians(latitudeOne.doubleValue());
        double latTwo = Math.toRadians(latitudeTwo.doubleValue());
        double deltaLat = Math.toRadians(latitudeTwo.doubleValue() - latitudeOne.doubleValue());
        double deltaLon = Math.toRadians(longitudeTwo.doubleValue() - longitudeOne.doubleValue());
        double a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2)
                + Math.cos(latOne) * Math.cos(latTwo)
                * Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
        // Floating-point rounding can produce a just-over-one value for antipodal points.
        a = Math.max(0d, Math.min(1d, a));
        double distance = 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return BigDecimal.valueOf(distance);
    }
}
