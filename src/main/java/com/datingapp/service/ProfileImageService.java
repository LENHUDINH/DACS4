package com.datingapp.service;

import com.datingapp.dto.profile.ProfileImageResponse;
import com.datingapp.entity.MediaFile;
import com.datingapp.entity.Message;
import com.datingapp.entity.Profile;
import com.datingapp.entity.ProfileImage;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.MediaPurpose;
import com.datingapp.entity.enums.MediaState;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.MediaFileRepository;
import com.datingapp.repository.MessageRepository;
import com.datingapp.repository.ProfileImageRepository;
import com.datingapp.repository.ProfileRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.storage.StorageService;
import com.datingapp.storage.StoredUpload;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@Service
public class ProfileImageService {

    private static final short MAX_PROFILE_IMAGES = 6;

    private final UserRepository userRepository;
    private final ProfileRepository profileRepository;
    private final ProfileImageRepository imageRepository;
    private final MediaFileRepository mediaRepository;
    private final MessageRepository messageRepository;
    private final StorageService storageService;
    private final InteractionPolicy interactionPolicy;

    public ProfileImageService(UserRepository userRepository,
                               ProfileRepository profileRepository,
                               ProfileImageRepository imageRepository,
                               MediaFileRepository mediaRepository,
                               MessageRepository messageRepository,
                               StorageService storageService,
                               InteractionPolicy interactionPolicy) {
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.imageRepository = imageRepository;
        this.mediaRepository = mediaRepository;
        this.messageRepository = messageRepository;
        this.storageService = storageService;
        this.interactionPolicy = interactionPolicy;
    }

    @Transactional(rollbackFor = Exception.class)
    public ProfileImageResponse upload(DatingUserPrincipal principal, MultipartFile file) {
        Long userId = principal.getUserId();
        lockOwner(userId);
        Profile profile = profileRepository.findByUserId(userId)
                .orElseThrow(() -> new BadRequestException("Hãy tạo hồ sơ trước khi tải ảnh."));
        List<ProfileImage> existing = imageRepository.findByProfile_UserIdOrderBySortOrderAsc(userId);
        if (existing.size() >= MAX_PROFILE_IMAGES) {
            throw new BadRequestException("Mỗi hồ sơ chỉ được tối đa 6 ảnh.");
        }
        compactSortOrder(existing);

        StoredUpload upload = storageService.storeProfileImage(userId, file);
        try {
            User owner = userRepository.getReferenceById(userId);
            MediaFile mediaFile = new MediaFile(upload.id());
            mediaFile.setOwner(owner);
            mediaFile.setPurpose(MediaPurpose.PROFILE_IMAGE);
            mediaFile.setStorageKey(upload.storageKey());
            mediaFile.setMimeType(upload.mimeType());
            mediaFile.setSizeBytes(upload.sizeBytes());
            mediaFile.setOriginalName(upload.originalName());
            mediaFile.setState(MediaState.ATTACHED);
            mediaRepository.saveAndFlush(mediaFile);

            ProfileImage image = new ProfileImage(profile, mediaFile, (short) existing.size());
            imageRepository.saveAndFlush(image);
            return toResponse(image);
        } catch (RuntimeException exception) {
            deleteQuietly(upload.storageKey());
            throw exception;
        }
    }

    @Transactional(rollbackFor = Exception.class)
    public void delete(DatingUserPrincipal principal, Long imageId) {
        lockOwner(principal.getUserId());
        ProfileImage image = imageRepository.findByIdAndProfile_UserId(imageId, principal.getUserId())
                .orElseThrow(() -> new NotFoundException("Ảnh không tồn tại."));
        MediaFile mediaFile = image.getMediaFile();
        imageRepository.delete(image);
        imageRepository.flush();
        compactSortOrder(imageRepository.findByProfile_UserIdOrderBySortOrderAsc(principal.getUserId()));
        mediaFile.setState(MediaState.DELETING);
        mediaRepository.delete(mediaFile);
        mediaRepository.flush();
        storageService.delete(mediaFile.getStorageKey());
    }

    @Transactional(rollbackFor = Exception.class)
    public ProfileImageResponse setAvatar(DatingUserPrincipal principal, Long imageId) {
        lockOwner(principal.getUserId());
        List<ProfileImage> images = imageRepository.findByProfile_UserIdOrderBySortOrderAsc(principal.getUserId());
        compactSortOrder(images);
        ProfileImage selected = images.stream()
                .filter(image -> image.getId().equals(imageId))
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Ảnh không tồn tại."));
        if (selected.getSortOrder() == 0) {
            return toResponse(selected);
        }

        ProfileImage avatar = images.get(0);
        short selectedOrder = selected.getSortOrder();
        selected.setSortOrder((short) 6);
        imageRepository.saveAndFlush(selected);
        avatar.setSortOrder(selectedOrder);
        imageRepository.saveAndFlush(avatar);
        selected.setSortOrder((short) 0);
        imageRepository.saveAndFlush(selected);
        return toResponse(selected);
    }

    private void lockOwner(Long userId) {
        // Serialize photo mutations, including the count check, across requests.
        userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
    }

    private void compactSortOrder(List<ProfileImage> images) {
        for (short index = 0; index < images.size(); index++) {
            ProfileImage image = images.get(index);
            if (image.getSortOrder() != index) {
                image.setSortOrder(index);
                // Move in ascending order into vacant slots so the unique
                // (user_id, sort_order) constraint remains valid at each flush.
                imageRepository.saveAndFlush(image);
            }
        }
    }

    @Transactional(readOnly = true)
    public MediaResource loadMedia(DatingUserPrincipal principal, UUID mediaId) {
        MediaFile mediaFile = mediaRepository.findById(mediaId)
                .orElseThrow(() -> new NotFoundException("Media không tồn tại."));
        if (mediaFile.getState() != MediaState.ATTACHED) {
            throw new NotFoundException("Media không tồn tại.");
        }
        if (mediaFile.getPurpose() == MediaPurpose.PROFILE_IMAGE) {
            interactionPolicy.assertProfileVisible(principal.getUserId(), mediaFile.getOwner().getId());
        } else if (mediaFile.getPurpose() == MediaPurpose.CHAT_IMAGE
                || mediaFile.getPurpose() == MediaPurpose.CHAT_VOICE) {
            Message message = messageRepository.findByMediaFile_Id(mediaId)
                    .orElseThrow(() -> new NotFoundException("Media không tồn tại."));
            interactionPolicy.requireActiveMatch(message.getMatch().getId(), principal.getUserId());
            if (message.getRecalledAt() != null) {
                throw new NotFoundException("Media đã được thu hồi.");
            }
        } else {
            throw new NotFoundException("Media không tồn tại.");
        }
        return new MediaResource(storageService.load(mediaFile.getStorageKey()),
                parseMediaType(mediaFile.getMimeType()), mediaFile.getOriginalName(),
                mediaFile.getPurpose() == MediaPurpose.CHAT_VOICE);
    }

    private ProfileImageResponse toResponse(ProfileImage image) {
        UUID mediaId = image.getMediaFile().getId();
        return new ProfileImageResponse(image.getId(), mediaId, "/api/media/" + mediaId, image.getSortOrder());
    }

    private MediaType parseMediaType(String value) {
        try {
            return MediaType.parseMediaType(value);
        } catch (IllegalArgumentException exception) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    private void deleteQuietly(String storageKey) {
        try {
            storageService.delete(storageKey);
        } catch (RuntimeException ignored) {
            // The metadata transaction will roll back; a later cleanup can retry this file.
        }
    }

    public record MediaResource(Resource resource, MediaType mediaType, String originalName, boolean rangeSupported) {
    }
}
