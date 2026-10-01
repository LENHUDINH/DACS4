package com.datingapp.repository;

import com.datingapp.entity.Block;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface BlockRepository extends JpaRepository<Block, Long> {

    boolean existsByBlocker_IdAndBlocked_Id(Long blockerId, Long blockedId);

    Optional<Block> findByBlocker_IdAndBlocked_Id(Long blockerId, Long blockedId);

    @Query("select case when count(b) > 0 then true else false end from Block b "
            + "where (b.blocker.id = :firstId and b.blocked.id = :secondId) "
            + "or (b.blocker.id = :secondId and b.blocked.id = :firstId)")
    boolean existsBetween(@Param("firstId") Long firstId, @Param("secondId") Long secondId);

    List<Block> findByBlocker_IdOrderByCreatedAtDesc(Long blockerId);

    List<Block> findAllByBlocker_IdOrBlocked_Id(Long blockerId, Long blockedId);
}
