package com.datingapp.dto.chat;

import java.util.List;
import com.datingapp.dto.call.CallResponse;

public record ChatHistoryResponse(List<ChatMessageResponse> items, int page, int size, boolean hasNext,
                                  List<CallResponse> calls) {
    public ChatHistoryResponse(List<ChatMessageResponse> items, int page, int size, boolean hasNext) {
        this(items, page, size, hasNext, List.of());
    }
}
