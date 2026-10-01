package com.datingapp.repository;

import com.datingapp.entity.Match;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import com.datingapp.entity.enums.MatchStatus;
import com.datingapp.entity.enums.MatchSource;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MatchRepository extends JpaRepository<Match, Long> {

    interface Participants { Long getLowId(); Long getHighId(); }
    @Query("select m.userLow.id as lowId, m.userHigh.id as highId from Match m where m.id = :id")
    Optional<Participants> findParticipants(@Param("id") Long id);

    @Query("select m from Match m where m.userLow.id = :lowId and m.userHigh.id = :highId")
    Optional<Match> findByCanonicalPair(@Param("lowId") Long lowId, @Param("highId") Long highId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Match m where m.userLow.id = :lowId and m.userHigh.id = :highId")
    Optional<Match> findByCanonicalPairForUpdate(@Param("lowId") Long lowId, @Param("highId") Long highId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Match m where m.id = :id")
    Optional<Match> findByIdForUpdate(@Param("id") Long id);

    @Query("select m from Match m where m.userLow.id = :userId or m.userHigh.id = :userId order by m.updatedAt desc, m.id desc")
    List<Match> findAllForUser(@Param("userId") Long userId);

    @Query("select m from Match m where (m.userLow.id = :userId or m.userHigh.id = :userId) " +
            "and (:status is null or m.status = :status) and (:source is null or m.source = :source) " +
            "order by m.updatedAt desc, m.id desc")
    Page<Match> findHistory(@Param("userId") Long userId, @Param("status") MatchStatus status,
                           @Param("source") MatchSource source, Pageable pageable);

    @Query("select case when m.userLow.id = :userId then m.userHigh.id else m.userLow.id end " +
            "from Match m where m.status = com.datingapp.entity.enums.MatchStatus.ACTIVE " +
            "and (m.userLow.id = :userId or m.userHigh.id = :userId)")
    List<Long> findActiveCounterpartIds(@Param("userId") Long userId);
}
