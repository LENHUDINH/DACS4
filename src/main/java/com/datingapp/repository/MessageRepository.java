package com.datingapp.repository;

import com.datingapp.entity.Message;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface MessageRepository extends JpaRepository<Message, Long> {

    Page<Message> findByMatch_IdOrderByIdDesc(Long matchId, Pageable pageable);

    Optional<Message> findBySender_IdAndClientMessageId(Long senderId, UUID clientMessageId);

    Optional<Message> findByMediaFile_Id(UUID mediaFileId);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select m from Message m where m.id = :id")
    Optional<Message> findByIdForUpdate(@org.springframework.data.repository.query.Param("id") Long id);

    java.util.List<Message> findByMatch_IdAndPinnedTrueAndRecalledAtIsNullOrderByIdDesc(Long matchId);

    Page<Message> findBySensitiveTrueOrderByIdDesc(Pageable pageable);
}
