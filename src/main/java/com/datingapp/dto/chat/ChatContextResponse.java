package com.datingapp.dto.chat;

import java.util.List;

public record ChatContextResponse(Long targetId, List<ChatMessageResponse> items) {}
