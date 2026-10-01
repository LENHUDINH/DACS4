package com.datingapp.dto.chat;

import java.math.BigDecimal;
import java.util.UUID;

public record ChatLocationRequest(UUID clientMessageId, BigDecimal latitude,
                                  BigDecimal longitude, String label) {
}
