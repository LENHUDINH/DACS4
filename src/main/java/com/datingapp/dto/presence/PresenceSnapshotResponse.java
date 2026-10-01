package com.datingapp.dto.presence;

import java.util.List;

public record PresenceSnapshotResponse(List<Long> onlineUserIds) {
}
