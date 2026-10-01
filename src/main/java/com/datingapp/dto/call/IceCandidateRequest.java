package com.datingapp.dto.call;

public record IceCandidateRequest(Long callId, String candidate, String sdpMid, Integer sdpMLineIndex) {
}
