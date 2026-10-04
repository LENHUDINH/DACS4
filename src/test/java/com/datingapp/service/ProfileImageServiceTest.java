package com.datingapp.service;

import com.datingapp.entity.MediaFile;
import com.datingapp.entity.Profile;
import com.datingapp.entity.ProfileImage;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.exception.BadRequestException;
import com.datingapp.repository.MediaFileRepository;
import com.datingapp.repository.MessageRepository;
import com.datingapp.repository.ProfileImageRepository;
import com.datingapp.repository.ProfileRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.storage.StorageService;
import com.datingapp.storage.StoredUpload;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProfileImageServiceTest {
    @Mock UserRepository users;
    @Mock ProfileRepository profiles;
    @Mock ProfileImageRepository images;
    @Mock MediaFileRepository media;
    @Mock MessageRepository messages;
    @Mock StorageService storage;
    @Mock InteractionPolicy policy;
    @InjectMocks ProfileImageService service;

    final DatingUserPrincipal viewer = new DatingUserPrincipal(1L, "one@example.test", "hash", AccountStatus.ACTIVE);
    final MockMultipartFile file = new MockMultipartFile("file", "photo.png", "image/png", new byte[]{1});
    User owner;
    Profile profile;

    @BeforeEach void setup() {
        owner = new User("one@example.test", "hash");
        ReflectionTestUtils.setField(owner, "id", 1L);
        profile = new Profile(owner);
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(owner));
    }

    @Test void uploadRepairsGapsLeftByDeletedPhotosBeforeAssigningNewSlot() {
        ProfileImage first = image(10L, 0), last = image(11L, 2);
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(profile));
        when(images.findByProfile_UserIdOrderBySortOrderAsc(1L)).thenReturn(List.of(first, last));
        when(storage.storeProfileImage(1L, file)).thenReturn(new StoredUpload(UUID.randomUUID(), "new.png", "image/png", 1, "photo.png"));
        when(users.getReferenceById(1L)).thenReturn(owner);

        var result = service.upload(viewer, file);

        assertThat(first.getSortOrder()).isZero();
        assertThat(last.getSortOrder()).isEqualTo((short) 1);
        assertThat(result.sortOrder()).isEqualTo((short) 2);
        var order = inOrder(users, images, storage);
        order.verify(users).findByIdForUpdate(1L);
        order.verify(images).findByProfile_UserIdOrderBySortOrderAsc(1L);
        order.verify(images).saveAndFlush(last);
        order.verify(storage).storeProfileImage(1L, file);
    }

    @Test void deletingAvatarPromotesNextPhotoAndCompactsRemainingSlots() {
        ProfileImage deleted = image(10L, 0), next = image(11L, 1), last = image(12L, 2);
        when(images.findByIdAndProfile_UserId(10L, 1L)).thenReturn(Optional.of(deleted));
        when(images.findByProfile_UserIdOrderBySortOrderAsc(1L)).thenReturn(List.of(next, last));

        service.delete(viewer, 10L);

        assertThat(next.getSortOrder()).isZero();
        assertThat(last.getSortOrder()).isEqualTo((short) 1);
        var order = inOrder(users, images);
        order.verify(users).findByIdForUpdate(1L);
        order.verify(images).findByIdAndProfile_UserId(10L, 1L);
        order.verify(images).delete(deleted);
        order.verify(images).flush();
        order.verify(images).findByProfile_UserIdOrderBySortOrderAsc(1L);
        order.verify(images).saveAndFlush(next);
        order.verify(images).saveAndFlush(last);
    }

    @Test void avatarSwapUsesVacantTemporarySlotAfterCompactingOldGaps() {
        ProfileImage first = image(10L, 1), selected = image(11L, 3);
        when(images.findByProfile_UserIdOrderBySortOrderAsc(1L)).thenReturn(List.of(first, selected));
        List<Short> savedOrders = new ArrayList<>();
        when(images.saveAndFlush(any())).thenAnswer(invocation -> {
            ProfileImage saved = invocation.getArgument(0);
            savedOrders.add(saved.getSortOrder());
            return saved;
        });

        assertThat(service.setAvatar(viewer, 11L).sortOrder()).isZero();

        assertThat(first.getSortOrder()).isEqualTo((short) 1);
        assertThat(savedOrders).containsExactly((short) 0, (short) 1, (short) 6, (short) 1, (short) 0);
        verify(users).findByIdForUpdate(1L);
    }

    @Test void uploadEnforcesPhotoLimitBeforeStoringFile() {
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(profile));
        when(images.findByProfile_UserIdOrderBySortOrderAsc(1L))
                .thenReturn(List.of(image(10L, 0), image(11L, 1), image(12L, 2), image(13L, 3), image(14L, 4), image(15L, 5)));

        assertThatThrownBy(() -> service.upload(viewer, file)).isInstanceOf(BadRequestException.class);

        verifyNoInteractions(storage, media);
        verify(images, never()).saveAndFlush(any());
    }

    private ProfileImage image(long id, int order) {
        MediaFile file = new MediaFile(UUID.randomUUID());
        file.setStorageKey(id + ".png");
        ProfileImage image = new ProfileImage(profile, file, (short) order);
        ReflectionTestUtils.setField(image, "id", id);
        return image;
    }
}
