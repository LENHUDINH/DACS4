package com.datingapp.dto.safety;

import com.datingapp.entity.enums.ReportReason;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record ReportRequest(
        @NotNull(message = "clientRequestId không được để trống")
        UUID clientRequestId,
        @NotNull(message = "Lý do report không được để trống")
        ReportReason reason,
        @Size(max = 1000, message = "Chi tiết tối đa 1000 ký tự")
        String details
) {
}
