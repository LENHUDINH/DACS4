package com.datingapp.dto.like;

import java.time.Instant;

/** One person who liked the current user and has not matched yet. */
public record LikedMeResponse(Long userId, String fullName, Integer age, String currentCity,
                              String imageUrl, boolean verified, Instant likedAt) {
}
