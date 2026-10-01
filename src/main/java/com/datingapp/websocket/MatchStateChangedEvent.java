package com.datingapp.websocket;
import com.datingapp.entity.enums.MatchStatus;
public record MatchStateChangedEvent(Long matchId, Long lowId, Long highId, MatchStatus status) { }
