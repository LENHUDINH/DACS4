package com.datingapp.repository;

import com.datingapp.entity.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    Optional<Notification> findByUser_IdAndEventKey(Long userId, String eventKey);

    Page<Notification> findByUser_IdOrderByIdDesc(Long userId, Pageable pageable);

    long countByUser_IdAndReadAtIsNull(Long userId);
}
