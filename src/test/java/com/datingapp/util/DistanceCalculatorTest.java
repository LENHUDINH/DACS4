package com.datingapp.util;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.math.RoundingMode;

import static org.assertj.core.api.Assertions.assertThat;

class DistanceCalculatorTest {

    @Test
    void returnsZeroForTheSamePoint() {
        BigDecimal distance = DistanceCalculator.haversineKm(
                new BigDecimal("16.0544"), new BigDecimal("108.2022"),
                new BigDecimal("16.0544"), new BigDecimal("108.2022"));

        assertThat(distance).isEqualByComparingTo("0.0");
    }

    @Test
    void computesShortDistanceAndIsSymmetric() {
        BigDecimal forward = DistanceCalculator.haversineKm(
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ONE);
        BigDecimal reverse = DistanceCalculator.haversineKm(
                BigDecimal.ZERO, BigDecimal.ONE, BigDecimal.ZERO, BigDecimal.ZERO);

        assertThat(forward).isCloseTo(new BigDecimal("111.195"),
                org.assertj.core.data.Offset.offset(new BigDecimal("0.001")));
        assertThat(reverse).isEqualByComparingTo(forward);
    }

    @Test
    void clampsAntipodalRoundingInsteadOfReturningNaN() {
        BigDecimal distance = DistanceCalculator.haversineKm(
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("180"));

        assertThat(distance).isCloseTo(new BigDecimal("20015.114"),
                org.assertj.core.data.Offset.offset(new BigDecimal("0.001")));
    }

    @Test
    void preservesPrecisionSoRadiusCanBeCheckedBeforeDisplayRounding() {
        BigDecimal justOverFiveKilometers = DistanceCalculator.haversineKm(
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("0.045"));

        assertThat(justOverFiveKilometers).isGreaterThan(new BigDecimal("5.0"));
        assertThat(justOverFiveKilometers.setScale(1, RoundingMode.HALF_UP)).isEqualByComparingTo("5.0");
    }
}
