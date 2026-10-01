package com.datingapp.dto.moderation;

import com.datingapp.entity.enums.ReportReason;
import com.datingapp.entity.enums.ReportStatus;

import java.time.Instant;

public record ReportView(Long id, Long reporterId, Long reportedId, ReportReason reason, String details,
                         ReportStatus status, Instant createdAt, Instant reviewedAt) {
}
