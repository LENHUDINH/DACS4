package com.datingapp.dto.like;

public record LikeResponse(Long targetUserId, boolean created, String state, Long matchId) {
}
