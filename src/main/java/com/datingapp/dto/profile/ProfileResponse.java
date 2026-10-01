package com.datingapp.dto.profile;

import com.datingapp.entity.enums.Gender;
import com.datingapp.entity.enums.LocationSource;
import com.datingapp.entity.enums.LookingFor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record ProfileResponse(
        Long userId,
        String fullName,
        LocalDate birthday,
        Integer age,
        Gender gender,
        LookingFor lookingFor,
        Short heightCm,
        BigDecimal weightKg,
        String hometown,
        String currentCity,
        BigDecimal latitude,
        BigDecimal longitude,
        LocationSource locationSource,
        String bio,
        List<InterestResponse> interests,
        List<ProfileImageResponse> images,
        boolean verified
) {
}
