package com.datingapp.controller;

import com.datingapp.dto.profile.InterestResponse;
import com.datingapp.dto.profile.PreferenceRequest;
import com.datingapp.dto.profile.PreferenceResponse;
import com.datingapp.dto.profile.ProfileImageResponse;
import com.datingapp.dto.profile.ProfileResponse;
import com.datingapp.dto.profile.ProfileUpsertRequest;
import com.datingapp.dto.profile.PublicProfileResponse;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.ProfileImageService;
import com.datingapp.service.ProfileService;
import jakarta.validation.Valid;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.Arrays;

@RestController
@RequestMapping("/api")
public class ProfileController {

    private final ProfileService profileService;
    private final ProfileImageService imageService;

    public ProfileController(ProfileService profileService, ProfileImageService imageService) {
        this.profileService = profileService;
        this.imageService = imageService;
    }

    @GetMapping({"/profile/me", "/profiles/me"})
    public ProfileResponse myProfile(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return profileService.getMyProfile(principal);
    }

    @PutMapping({"/profile/me", "/profiles/me"})
    public ProfileResponse saveProfile(@AuthenticationPrincipal DatingUserPrincipal principal,
                                       @Valid @RequestBody ProfileUpsertRequest request) {
        return profileService.saveMyProfile(principal, request);
    }

    @GetMapping("/profiles/{userId}")
    public PublicProfileResponse publicProfile(@AuthenticationPrincipal DatingUserPrincipal principal,
                                               @PathVariable Long userId) {
        return profileService.getPublicProfile(principal, userId);
    }

    @GetMapping("/preferences/me")
    public PreferenceResponse preferences(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return profileService.getPreferences(principal);
    }

    @PutMapping("/preferences/me")
    public PreferenceResponse savePreferences(@AuthenticationPrincipal DatingUserPrincipal principal,
                                              @Valid @RequestBody PreferenceRequest request) {
        return profileService.savePreferences(principal, request);
    }

    @GetMapping("/interests")
    public List<InterestResponse> interests() {
        return profileService.listInterests();
    }

    @PostMapping("/profile/images")
    @ResponseStatus(HttpStatus.CREATED)
    public ProfileImageResponse uploadImage(@AuthenticationPrincipal DatingUserPrincipal principal,
                                            @RequestParam("file") MultipartFile file) {
        return imageService.upload(principal, file);
    }

    @DeleteMapping("/profile/images/{imageId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteImage(@AuthenticationPrincipal DatingUserPrincipal principal,
                            @PathVariable Long imageId) {
        imageService.delete(principal, imageId);
    }

    @PostMapping("/profile/images/{imageId}/avatar")
    public ProfileImageResponse setAvatar(@AuthenticationPrincipal DatingUserPrincipal principal,
                                          @PathVariable Long imageId) {
        return imageService.setAvatar(principal, imageId);
    }

    @GetMapping("/media/{mediaId}")
    public ResponseEntity<?> media(@AuthenticationPrincipal DatingUserPrincipal principal,
                                          @PathVariable UUID mediaId,
                                          @RequestHeader(value = HttpHeaders.RANGE, required = false) String rangeHeader) {
        ProfileImageService.MediaResource media = imageService.loadMedia(principal, mediaId);
        if (media.rangeSupported() && rangeHeader != null) {
            return rangedMedia(media, rangeHeader);
        }
        HttpHeaders headers = new HttpHeaders();
        if (media.rangeSupported()) headers.set(HttpHeaders.ACCEPT_RANGES, "bytes");
        if (media.originalName() != null) {
            headers.setContentDisposition(ContentDisposition.inline()
                    .filename(media.originalName(), StandardCharsets.UTF_8).build());
        }
        return ResponseEntity.ok()
                .headers(headers)
                .contentType(media.mediaType())
                .body(media.resource());
    }

    private ResponseEntity<byte[]> rangedMedia(ProfileImageService.MediaResource media, String rangeHeader) {
        byte[] bytes;
        try {
            bytes = media.resource().getInputStream().readAllBytes();
        } catch (java.io.IOException exception) {
            throw new com.datingapp.storage.StorageException("Không thể đọc media.", exception);
        }
        Matcher matcher = Pattern.compile("bytes=(\\d*)-(\\d*)").matcher(rangeHeader.trim());
        if (!matcher.matches() || bytes.length == 0) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */" + bytes.length).build();
        }
        long start;
        long end;
        try {
            if (matcher.group(1).isEmpty()) {
                long suffixLength = Long.parseLong(matcher.group(2));
                if (suffixLength <= 0) throw new NumberFormatException();
                start = Math.max(0, bytes.length - suffixLength);
                end = bytes.length - 1L;
            } else {
                start = Long.parseLong(matcher.group(1));
                end = matcher.group(2).isEmpty() ? bytes.length - 1L : Long.parseLong(matcher.group(2));
            }
        } catch (NumberFormatException exception) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */" + bytes.length).build();
        }
        if (start < 0 || start >= bytes.length || end < start) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */" + bytes.length).build();
        }
        end = Math.min(end, bytes.length - 1L);
        int from = Math.toIntExact(start);
        int to = Math.toIntExact(end + 1);
        byte[] partial = Arrays.copyOfRange(bytes, from, to);
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.ACCEPT_RANGES, "bytes");
        headers.set(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + bytes.length);
        headers.setContentLength(partial.length);
        headers.setContentType(media.mediaType());
        return new ResponseEntity<>(partial, headers, HttpStatus.PARTIAL_CONTENT);
    }
}
