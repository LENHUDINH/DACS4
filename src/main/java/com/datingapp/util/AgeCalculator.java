package com.datingapp.util;

import java.time.LocalDate;
import java.time.Period;

public final class AgeCalculator {

    private AgeCalculator() {
    }

    public static int ageAt(LocalDate birthday, LocalDate today) {
        return Period.between(birthday, today).getYears();
    }
}
