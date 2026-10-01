package com.datingapp.repository;

import com.datingapp.entity.Call;
import com.datingapp.entity.enums.CallStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.Collection;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CallRepository extends JpaRepository<Call, Long> {

    Optional<Call> findByCaller_IdAndClientRequestId(Long callerId, UUID clientRequestId);

    Optional<Call> findFirstByMatch_IdAndStatusInOrderByCreatedAtDesc(Long matchId, Collection<CallStatus> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Call c where c.id = :id")
    Optional<Call> findByIdForUpdate(@Param("id") Long id);

    @Query("select c from Call c where (c.caller.id = :userId or c.callee.id = :userId) " +
            "and c.status in :statuses order by c.createdAt desc")
    List<Call> findActiveForUser(@Param("userId") Long userId,
                                 @Param("statuses") Collection<CallStatus> statuses);

    @Query("select c from Call c where c.match.id = :matchId and c.status in :statuses")
    List<Call> findByMatchIdAndStatuses(@Param("matchId") Long matchId,
                                        @Param("statuses") Collection<CallStatus> statuses);

    List<Call> findByStatusIn(Collection<CallStatus> statuses);

    List<Call> findByStatusAndCreatedAtBefore(CallStatus status, Instant cutoff);

    List<Call> findByStatusAndAcceptedAtBefore(CallStatus status, Instant cutoff);
}
