package com.datingapp.repository;
import com.datingapp.entity.MatchActivity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface MatchActivityRepository extends JpaRepository<MatchActivity, Long> {
    Optional<MatchActivity> findFirstByMatch_IdOrderByIdDesc(Long matchId);
    Page<MatchActivity> findByMatch_IdOrderByIdDesc(Long matchId, Pageable pageable);
}
