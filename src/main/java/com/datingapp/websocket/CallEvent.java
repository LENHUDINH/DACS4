package com.datingapp.websocket;

import com.datingapp.entity.enums.CallStatus;
import com.datingapp.entity.enums.CallType;
import com.datingapp.dto.call.CallResponse;

import java.time.Instant;

public record CallEvent(String eventType, Long callId, Long matchId, Long callerId, Long calleeId,
                        CallType callType, CallStatus status, String sdp, String candidate,
                        String sdpMid, Integer sdpMLineIndex, String reason, Instant occurredAt,
                        CallResponse summary) {
}
