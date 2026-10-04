package com.datingapp.dto.profile;
public record OnboardingResponse(short currentStep, boolean completed, Checks checks) {
    public record Checks(boolean profile, boolean photo, boolean bio, boolean interests, boolean preferences) {}
}
