package com.datingapp.dto.call;

import com.datingapp.entity.enums.CallStatus;
import com.datingapp.entity.enums.CallType;

import java.time.Instant;
import java.time.Duration;
import com.datingapp.entity.Call;
import com.fasterxml.jackson.annotation.JsonProperty;

public record CallResponse(Long callId, Long matchId, Long callerId, Long calleeId,
                           Long otherUserId, CallType callType,
                           CallStatus status, Instant createdAt, Instant acceptedAt,
                           Instant connectedAt, Instant endedAt, String endReason) {
    @JsonProperty("durationSeconds")
    public Long durationSeconds() {
        return connectedAt == null || endedAt == null ? null
                : Math.max(0, Duration.between(connectedAt, endedAt).getSeconds());
    }

    public static CallResponse from(Call call, Long viewerId) {
        Long otherId = call.getCaller().getId().equals(viewerId)
                ? call.getCallee().getId() : call.getCaller().getId();
        return new CallResponse(call.getId(), call.getMatch().getId(), call.getCaller().getId(),
                call.getCallee().getId(), otherId, call.getCallType(), call.getStatus(),
                call.getCreatedAt(), call.getAcceptedAt(), call.getConnectedAt(),
                call.getEndedAt(), call.getEndReason());
    }
}
