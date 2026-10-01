package com.datingapp.dto.call;

import com.datingapp.entity.enums.CallType;

import java.util.UUID;

public record CallRequest(Long matchId, UUID clientRequestId, CallType callType) {
}
