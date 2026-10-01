package com.datingapp.dto.safety;

import com.datingapp.entity.enums.ReportReason;
import com.datingapp.entity.enums.ReportStatus;

import java.time.Instant;
import java.util.UUID;

public record ReportResponse(Long id, Long reportedUserId, UUID clientRequestId,
                             ReportReason reason, ReportStatus status, Instant createdAt) {
}
