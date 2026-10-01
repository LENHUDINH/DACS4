package com.datingapp.service;

import com.datingapp.dto.safety.ReportRequest;
import com.datingapp.dto.safety.ReportResponse;
import com.datingapp.entity.Report;
import com.datingapp.entity.User;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.ReportRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {

    private final UserRepository userRepository;
    private final ReportRepository reportRepository;
    private final InteractionPolicy interactionPolicy;

    public ReportService(UserRepository userRepository,
                         ReportRepository reportRepository,
                         InteractionPolicy interactionPolicy) {
        this.userRepository = userRepository;
        this.reportRepository = reportRepository;
        this.interactionPolicy = interactionPolicy;
    }

    @Transactional
    public ReportResponse report(DatingUserPrincipal principal, Long targetId, ReportRequest request) {
        Long reporterId = principal.getUserId();
        if (reporterId.equals(targetId)) {
            throw new BadRequestException("Không thể report chính mình.");
        }
        Report existing = reportRepository.findByReporter_IdAndClientRequestId(reporterId, request.clientRequestId())
                .orElse(null);
        if (existing != null) {
            return toResponse(existing);
        }
        User reporter = interactionPolicy.activeUser(reporterId);
        User reported = interactionPolicy.activeUser(targetId);
        Report report = new Report(reporter, reported, request.clientRequestId(), request.reason(), normalize(request.details()));
        return toResponse(reportRepository.saveAndFlush(report));
    }

    @Transactional(readOnly = true)
    public java.util.List<ReportResponse> history(DatingUserPrincipal principal) {
        return reportRepository.findByReporter_IdOrderByIdDesc(principal.getUserId()).stream()
                .map(this::toResponse).toList();
    }

    private ReportResponse toResponse(Report report) {
        return new ReportResponse(report.getId(), report.getReported().getId(), report.getClientRequestId(),
                report.getReason(), report.getStatus(), report.getCreatedAt());
    }

    private String normalize(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.trim();
        return normalized.isEmpty() ? null : normalized;
    }
}
