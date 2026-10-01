package com.datingapp.repository;

import com.datingapp.entity.EmailOutbox;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmailOutboxRepository extends JpaRepository<EmailOutbox, Long> {

    Page<EmailOutbox> findAllByOrderByIdDesc(Pageable pageable);
}
