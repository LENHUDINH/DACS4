package com.datingapp.repository;

import com.datingapp.entity.Message;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/** Page the combined timeline, rather than independently paging calls and messages. */
public interface ChatTimelineRepository extends Repository<Message, Long> {
    interface Entry {
        Long getId();
        String getEntryType();
    }

    @Query(value = """
            SELECT id, 'MESSAGE' AS entryType, created_at AS occurredAt
            FROM messages WHERE match_id = :matchId
            UNION ALL
            SELECT id, 'CALL' AS entryType, COALESCE(ended_at, created_at) AS occurredAt
            FROM calls WHERE match_id = :matchId
                AND status IN ('ENDED', 'REJECTED', 'CANCELLED', 'MISSED', 'FAILED')
            ORDER BY occurredAt DESC, entryType DESC, id DESC
            """, nativeQuery = true)
    Slice<Entry> findTimeline(@Param("matchId") Long matchId, Pageable pageable);
}
