package com.datingapp.dto.discovery;

import com.datingapp.dto.profile.PublicProfileResponse;

public record DiscoveryCardResponse(PublicProfileResponse profile, boolean likedByMe, Long activeMatchId) {
}
