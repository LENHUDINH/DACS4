package com.datingapp.util;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

class AgeCalculatorTest {

    @Test
    void countsAgeOnlyAfterBirthday() {
        LocalDate birthday = LocalDate.of(2000, 9, 24);

        assertThat(AgeCalculator.ageAt(birthday, LocalDate.of(2026, 9, 23))).isEqualTo(25);
        assertThat(AgeCalculator.ageAt(birthday, LocalDate.of(2026, 9, 24))).isEqualTo(26);
    }

    @Test
    void handlesLeapDayBirthdayAtEndOfFebruary() {
        LocalDate birthday = LocalDate.of(2004, 2, 29);

        assertThat(AgeCalculator.ageAt(birthday, LocalDate.of(2025, 2, 28))).isEqualTo(20);
        assertThat(AgeCalculator.ageAt(birthday, LocalDate.of(2025, 3, 1))).isEqualTo(21);
    }
}
