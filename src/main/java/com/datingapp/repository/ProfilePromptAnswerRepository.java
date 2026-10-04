package com.datingapp.repository;
import com.datingapp.entity.ProfilePromptAnswer;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface ProfilePromptAnswerRepository extends JpaRepository<ProfilePromptAnswer, Long> {
    List<ProfilePromptAnswer> findByProfile_UserIdOrderBySortOrderAsc(Long userId);
    void deleteByProfile_UserId(Long userId);
}
