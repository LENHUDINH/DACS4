package com.datingapp.repository;

import com.datingapp.entity.UserPreference;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserPreferenceRepository extends JpaRepository<UserPreference, Long> {

    Optional<UserPreference> findByUserId(Long userId);

    List<UserPreference> findAllByUserIdIn(Collection<Long> userIds);
}
