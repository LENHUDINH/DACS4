package com.datingapp.dto.profile;

import com.datingapp.entity.enums.Gender;
import com.datingapp.entity.enums.LookingFor;

import java.math.BigDecimal;
import java.util.List;

public record PublicProfileResponse(
        Long userId,
        String fullName,
        Integer age,
        Gender gender,
        LookingFor lookingFor,
        Short heightCm,
        BigDecimal weightKg,
        String hometown,
        String currentCity,
        BigDecimal distanceKm,
        String bio,
        List<InterestResponse> interests,
        List<ProfileImageResponse> images,
        boolean verified
) {
}
