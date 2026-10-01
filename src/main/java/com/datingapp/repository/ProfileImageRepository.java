package com.datingapp.repository;

import com.datingapp.entity.ProfileImage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProfileImageRepository extends JpaRepository<ProfileImage, Long> {

    List<ProfileImage> findByProfile_UserIdOrderBySortOrderAsc(Long userId);

    long countByProfile_UserId(Long userId);

    Optional<ProfileImage> findByIdAndProfile_UserId(Long imageId, Long userId);

    Optional<ProfileImage> findByMediaFile_Id(UUID mediaFileId);
}
