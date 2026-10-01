package com.datingapp.repository;

import com.datingapp.entity.MediaFile;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface MediaFileRepository extends JpaRepository<MediaFile, UUID> {

    Optional<MediaFile> findByStorageKey(String storageKey);
}
