package com.datingapp.storage;

import java.util.UUID;

public record StoredUpload(
        UUID id,
        String storageKey,
        String mimeType,
        long sizeBytes,
        String originalName
) {
}
