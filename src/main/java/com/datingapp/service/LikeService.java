package com.datingapp.service;

import com.datingapp.dto.like.LikedMeResponse;
import com.datingapp.dto.like.LikeResponse;
import com.datingapp.entity.Like;
import com.datingapp.entity.Match;
import com.datingapp.entity.Profile;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.MatchSource;
import com.datingapp.entity.enums.MatchStatus;
import com.datingapp.entity.enums.NotificationType;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.ConflictException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.LikeRepository;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.ProfileRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class LikeService {

    private final UserRepository userRepository;
    private final ProfileRepository profileRepository;
    private final LikeRepository likeRepository;
    private final MatchRepository matchRepository;
    private final RandomMatchEligibility eligibility;
    private final InteractionPolicy interactionPolicy;
    private final MatchService matchService;
    private final NotificationService notificationService;

    public LikeService(UserRepository userRepository,
                       ProfileRepository profileRepository,
                       LikeRepository likeRepository,
                       MatchRepository matchRepository,
                       RandomMatchEligibility eligibility,
                       InteractionPolicy interactionPolicy,
                       MatchService matchService,
                       NotificationService notificationService) {
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.likeRepository = likeRepository;
        this.matchRepository = matchRepository;
        this.eligibility = eligibility;
        this.interactionPolicy = interactionPolicy;
        this.matchService = matchService;
        this.notificationService = notificationService;
    }

    @Transactional
    public LikeResponse like(DatingUserPrincipal principal, Long targetId) {
        Long actorId = principal.getUserId();
        if (actorId.equals(targetId)) {
            throw new BadRequestException("Không thể Like chính mình.");
        }
        lockUsers(actorId, targetId);
        interactionPolicy.assertCanInteract(actorId, targetId);
        User actor = userRepository.getReferenceById(actorId);
        User target = userRepository.getReferenceById(targetId);
        Profile targetProfile = profileRepository.findByUserId(targetId)
                .orElseThrow(() -> new NotFoundException("Hồ sơ không tồn tại."));
        if (targetProfile.getImages().isEmpty()) {
            throw new ConflictException("Hồ sơ này chưa sẵn sàng để ghép đôi.");
        }

        Match existingMatch = matchRepository.findByCanonicalPair(
                Math.min(actorId, targetId), Math.max(actorId, targetId)).orElse(null);
        if (existingMatch != null) {
            if (existingMatch.getStatus() != MatchStatus.ACTIVE) {
                throw new ConflictException("Cặp này đã kết thúc và không thể ghép lại.");
            }
            return new LikeResponse(targetId, false, "MATCHED", existingMatch.getId());
        }

        Like current = likeRepository.findByLiker_IdAndLiked_Id(actorId, targetId).orElse(null);
        Like reverse = likeRepository.findByLiker_IdAndLiked_Id(targetId, actorId).orElse(null);
        if ((current == null || reverse != null) && !eligibility.canPair(actorId, targetId)) {
            throw new ConflictException("Hồ sơ này không phù hợp với tiêu chí tìm kiếm hai chiều.");
        }
        boolean created = current == null;
        if (current == null) {
            current = likeRepository.saveAndFlush(new Like(actor, target));
            notificationService.createIfAbsent(target, actor, NotificationType.LIKE_RECEIVED,
                    "like:" + current.getId(), null, null, null);
        }

        if (reverse == null) {
            return new LikeResponse(targetId, created, "PENDING", null);
        }

        Match match = matchService.createIfAbsent(actor, target, MatchSource.MUTUAL_LIKE);
        notificationService.createIfAbsent(actor, target, NotificationType.MATCH_FOUND,
                "match:" + match.getId() + ":user:" + actorId, match, null, null);
        notificationService.createIfAbsent(target, actor, NotificationType.MATCH_FOUND,
                "match:" + match.getId() + ":user:" + targetId, match, null, null);
        return new LikeResponse(targetId, created, "MATCHED", match.getId());
    }

    private void lockUsers(Long firstId, Long secondId) {
        long low = Math.min(firstId, secondId);
        long high = Math.max(firstId, secondId);
        userRepository.findByIdForUpdate(low)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
        userRepository.findByIdForUpdate(high)
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
    }

    /**
     * People who liked the current user, newest first.
     *
     * <p>Only likes that have not already become a match are listed, and blocked or
     * inactive accounts are filtered out, so this never exposes someone the user
     * cannot interact with.
     */
    @Transactional(readOnly = true)
    public List<LikedMeResponse> received(DatingUserPrincipal principal) {
        Long myId = principal.getUserId();
        List<Like> likes = likeRepository.findAllByLiked_IdOrderByIdDesc(myId);
        List<LikedMeResponse> result = new java.util.ArrayList<>();
        for (Like like : likes) {
            Long likerId = like.getLiker().getId();
            // A mutual like already produced a match and shows up under Connections.
            if (likeRepository.existsByLiker_IdAndLiked_Id(myId, likerId)) {
                continue;
            }
            if (!interactionPolicy.canInteract(myId, likerId)) {
                continue;
            }
            Profile profile = profileRepository.findByUserId(likerId).orElse(null);
            if (profile == null) {
                continue;
            }
            String imageUrl = profile.getImages().isEmpty()
                    ? null : "/api/media/" + profile.getImages().get(0).getMediaFile().getId();
            result.add(new LikedMeResponse(likerId, profile.getFullName(),
                    com.datingapp.util.AgeCalculator.ageAt(profile.getBirthday(), java.time.LocalDate.now()),
                    profile.getCurrentCity(), imageUrl, Boolean.TRUE.equals(profile.getVerified()),
                    like.getCreatedAt()));
        }
        return result;
    }
}
