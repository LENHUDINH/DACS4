package com.datingapp.dto.profile;
import jakarta.validation.constraints.*;
public record OnboardingRequest(@NotNull @Min(1) @Max(4) Short currentStep, @NotNull Boolean completed) {}
