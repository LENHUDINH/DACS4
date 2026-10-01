package com.datingapp.repository;

import com.datingapp.entity.Report;
import com.datingapp.entity.enums.ReportStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReportRepository extends JpaRepository<Report, Long> {

    Optional<Report> findByReporter_IdAndClientRequestId(Long reporterId, UUID clientRequestId);

    List<Report> findAllByOrderByIdDesc();

    List<Report> findByReporter_IdOrderByIdDesc(Long reporterId);

    List<Report> findByStatusOrderByIdDesc(ReportStatus status);
}
