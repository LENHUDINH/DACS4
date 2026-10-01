package com.datingapp.service;

import com.datingapp.dto.profile.PublicProfileResponse;
import com.datingapp.entity.*;
import com.datingapp.entity.enums.*;
import com.datingapp.exception.BadRequestException;
import com.datingapp.repository.*;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.websocket.PresenceService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DiscoveryServiceTest {
    @Mock ProfileRepository profiles;
    @Mock UserPreferenceRepository preferences;
    @Mock BlockRepository blocks;
    @Mock LikeRepository likes;
    @Mock MatchRepository matches;
    @Mock ProfileService profileService;
    @Mock InterestRepository interests;
    @Mock PresenceService presence;
    @InjectMocks DiscoveryService service;
    private final DatingUserPrincipal viewer = new DatingUserPrincipal(1L, "viewer@example.test", "hash", AccountStatus.ACTIVE);

    @Test void multipleInterestsMatchAnySelectionBeforePagination() throws Exception {
        Interest books = id(new Interest("Đọc sách"), 1L), music = id(new Interest("Âm nhạc"), 2L);
        Profile one = profile(2L), two = profile(3L), three = profile(4L);
        two.setInterests(new LinkedHashSet<>(List.of(books))); three.setInterests(new LinkedHashSet<>(List.of(music)));
        candidates(List.of(one, two, three));
        when(interests.findAllById(Set.of(1L,2L))).thenReturn(List.of(books,music));
        when(profileService.toPublicResponse(eq(two), isNull())).thenReturn(response(two));
        when(profileService.toPublicResponse(eq(three), isNull())).thenReturn(response(three));
        var result = discover(List.of(1L,2L), null, 0, 1);
        assertThat(result.items()).extracting(c -> c.profile().userId()).containsExactly(3L);
        assertThat(result.hasNext()).isTrue();
        assertThat(discover(List.of(1L,2L), null, 1, 1).items()).extracting(c -> c.profile().userId()).containsExactly(4L);
    }

    @Test void recentActivityIncludesOnlineAndRecentDisconnectButNotStaleOrUnknown() throws Exception {
        Profile online = profile(2L), recent = profile(3L), stale = profile(4L), unknown = profile(5L);
        recent.getUser().setLastSeenAt(Instant.now().minusSeconds(3600));
        stale.getUser().setLastSeenAt(Instant.now().minusSeconds(25 * 3600));
        candidates(List.of(online,recent,stale,unknown));
        when(presence.isOnline(2L)).thenReturn(true);
        when(profileService.toPublicResponse(eq(online), isNull())).thenReturn(response(online));
        when(profileService.toPublicResponse(eq(recent), isNull())).thenReturn(response(recent));
        assertThat(discover(null,24,0,20).items()).extracting(c -> c.profile().userId()).containsExactly(2L,3L);
    }

    @Test void hiddenOnlineStatusCannotBeInferredFromActivityFilter() throws Exception {
        Profile hidden = profile(2L); hidden.getUser().setLastSeenAt(Instant.now());
        List<UserPreference> settings = candidates(List.of(hidden)); settings.getFirst().setHideOnlineStatus(true);
        assertThat(discover(null,24,0,20).items()).isEmpty();
        verifyNoInteractions(presence,profileService);
    }

    @Test void withoutActivityFilterHiddenStatusAndUnknownActivityDoNotHideProfiles() throws Exception {
        Profile candidate = profile(2L);
        candidates(List.of(candidate)).getFirst().setHideOnlineStatus(true);
        when(profileService.toPublicResponse(eq(candidate), isNull())).thenReturn(response(candidate));
        assertThat(discover(null,null,0,20).items()).hasSize(1);
        verifyNoInteractions(presence);
    }

    @Test void pausedProfileIsExcludedEvenWithoutFilters() throws Exception {
        Profile candidate = profile(2L); candidates(List.of(candidate)).getFirst().setProfilePaused(true);
        assertThat(discover(null,null,0,20).items()).isEmpty();
        verifyNoInteractions(profileService);
    }

    @Test void counterpartAgePreferenceStillApplies() throws Exception {
        Profile candidate = profile(2L); candidates(List.of(candidate)).getFirst().setMinAge((short) 60);
        assertThat(discover(null,null,0,20).items()).isEmpty();
        verifyNoInteractions(profileService);
    }

    @Test void rejectsUnknownOrTooManyInterestsBeforeFetchingProfiles() {
        assertThatThrownBy(() -> discover(List.of(999L),null,0,20)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> discover(Collections.nCopies(11,1L),null,0,20)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> discover(List.of(-1L),null,0,20)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(profiles);
    }

    @Test void rejectsUnsupportedActivityWindow() {
        assertThatThrownBy(() -> discover(null,0,0,20)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> discover(null,25,0,20)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(profiles);
    }

    private com.datingapp.dto.discovery.DiscoveryResponse discover(List<Long> interestIds, Integer active, int page, int size) {
        return service.discover(viewer,null,null,null,null,null,page,size,interestIds,active);
    }
    private List<UserPreference> candidates(List<Profile> values) throws Exception {
        Profile owner = profile(1L);
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(owner));
        when(preferences.findByUserId(1L)).thenReturn(Optional.of(new UserPreference(owner.getUser())));
        when(profiles.findDiscoveryCandidates(eq(1L),eq(AccountStatus.ACTIVE),isNull(),any(),any(),isNull(),any())).thenReturn(values);
        List<UserPreference> settings = values.stream().map(p -> new UserPreference(p.getUser())).toList();
        when(preferences.findAllByUserIdIn(any())).thenReturn(settings);
        return settings;
    }
    private Profile profile(long userId) throws Exception {
        Profile profile = new Profile(id(new User(userId + "@example.test","hash"),userId));
        profile.setFullName("Hồ sơ " + userId); profile.setBirthday(LocalDate.now().minusYears(25));
        profile.setGender(Gender.FEMALE); profile.setLookingFor(LookingFor.ANY); profile.setCurrentCity("Đà Nẵng");
        return profile;
    }
    private PublicProfileResponse response(Profile p) {
        return new PublicProfileResponse(p.getUserId(),p.getFullName(),25,p.getGender(),p.getLookingFor(),null,null,null,p.getCurrentCity(),null,null,List.of(),List.of(),false);
    }
    private static <T> T id(T entity, Long id) throws Exception {
        var field=entity.getClass().getDeclaredField("id"); field.setAccessible(true); field.set(entity,id); return entity;
    }
}
