package com.datingapp.dto.profile;

import java.util.UUID;

public record ProfileImageResponse(Long id, UUID mediaId, String url, Short sortOrder) {
}
