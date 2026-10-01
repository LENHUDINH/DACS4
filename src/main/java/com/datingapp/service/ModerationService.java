package com.datingapp.service;

import com.datingapp.dto.moderation.ReportView;
import com.datingapp.dto.moderation.SensitiveMessageView;
import com.datingapp.entity.Message;
import com.datingapp.entity.Report;
import com.datingapp.entity.enums.ReportStatus;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.MessageRepository;
import com.datingapp.repository.ReportRepository;
import com.datingapp.security.DatingUserPrincipal;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

/** Admin-only review of user reports and moderation-flagged messages. */
@Service
public class ModerationService {

    private final ReportRepository reportRepository;
    private final MessageRepository messageRepository;
    private final com.datingapp.repository.ProfileRepository profileRepository;

    public ModerationService(ReportRepository reportRepository, MessageRepository messageRepository,
                             com.datingapp.repository.ProfileRepository profileRepository) {
        this.reportRepository = reportRepository;
        this.messageRepository = messageRepository;
        this.profileRepository = profileRepository;
    }

    /** Grants or removes the trust badge shown on profile cards. */
    @Transactional
    public void setVerified(DatingUserPrincipal principal, Long userId, boolean verified) {
        com.datingapp.entity.Profile profile = profileRepository.findByUserId(userId)
                .orElseThrow(() -> new NotFoundException("Hồ sơ không tồn tại."));
        profile.setVerified(verified);
        profile.setVerifiedAt(verified ? Instant.now() : null);
        profileRepository.saveAndFlush(profile);
    }

    @Transactional(readOnly = true)
    public List<ReportView> listReports(DatingUserPrincipal principal, ReportStatus status) {
        List<Report> reports = status == null
                ? reportRepository.findAllByOrderByIdDesc()
                : reportRepository.findByStatusOrderByIdDesc(status);
        return reports.stream().map(this::toView).toList();
    }

    @Transactional
    public ReportView updateReportStatus(DatingUserPrincipal principal, Long reportId, ReportStatus status) {
        if (status == null) {
            throw new com.datingapp.exception.BadRequestException("Trạng thái báo cáo là bắt buộc.");
        }
        Report report = reportRepository.findById(reportId)
                .orElseThrow(() -> new NotFoundException("Báo cáo không tồn tại."));
        report.setStatus(status);
        if (status != ReportStatus.OPEN && report.getReviewedAt() == null) {
            report.setReviewedAt(Instant.now());
        }
        return toView(reportRepository.saveAndFlush(report));
    }

    @Transactional(readOnly = true)
    public List<SensitiveMessageView> listSensitiveMessages(DatingUserPrincipal principal, int limit) {
        int size = Math.min(Math.max(limit, 1), 100);
        return messageRepository.findBySensitiveTrueOrderByIdDesc(PageRequest.of(0, size)).stream()
                .map(this::toView)
                .toList();
    }

    /** Clears the flag once a moderator has judged the content acceptable. */
    @Transactional
    public void clearSensitivity(DatingUserPrincipal principal, Long messageId) {
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new NotFoundException("Tin nhắn không tồn tại."));
        message.setSensitive(false);
        message.setModerationNote(null);
        messageRepository.saveAndFlush(message);
    }

    private ReportView toView(Report report) {
        return new ReportView(report.getId(),
                report.getReporter() == null ? null : report.getReporter().getId(),
                report.getReported() == null ? null : report.getReported().getId(),
                report.getReason(), report.getDetails(), report.getStatus(),
                report.getCreatedAt(), report.getReviewedAt());
    }

    private SensitiveMessageView toView(Message message) {
        return new SensitiveMessageView(message.getId(), message.getMatch().getId(),
                message.getSender() == null ? null : message.getSender().getId(),
                message.getContent(), message.getModerationNote(), message.getCreatedAt());
    }
}
