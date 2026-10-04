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
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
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

    @Test void firstPageStopsAfterBoundedBatchAndDoesNotBuildOffscreenCards() throws Exception {
        List<Profile> values = new ArrayList<>();
        for (long userId = 2; userId <= 201; userId++) values.add(profile(userId));
        candidates(values);
        when(profileService.toPublicResponse(eq(values.getFirst()), isNull())).thenReturn(response(values.getFirst()));

        var result = discover(null, null, 0, 1);

        assertThat(result.items()).extracting(c -> c.profile().userId()).containsExactly(2L);
        assertThat(result.hasNext()).isTrue();
        verify(profiles, times(1)).findDiscoveryCandidates(anyLong(), any(), isNull(), any(), any(), isNull(),
                argThat(pageable -> pageable.isPaged() && pageable.getPageSize() == 100));
        verify(profileService, times(1)).toPublicResponse(any(), any());
        verify(likes).findAllByLiker_IdAndLiked_IdIn(1L, Set.of(2L));
    }

    @Test void continuesAcrossBatchesWhenEarlyCandidatesAreFilteredOut() throws Exception {
        List<Profile> values = new ArrayList<>();
        for (long userId = 2; userId <= 104; userId++) values.add(profile(userId));
        List<UserPreference> settings = candidates(values);
        settings.subList(0, 100).forEach(preference -> preference.setProfilePaused(true));
        Profile visible = values.get(101);
        when(profileService.toPublicResponse(eq(visible), isNull())).thenReturn(response(visible));

        var result = discover(null, null, 1, 1);

        assertThat(result.items()).extracting(c -> c.profile().userId()).containsExactly(103L);
        assertThat(result.hasNext()).isTrue();
        verify(profiles, times(2)).findDiscoveryCandidates(anyLong(), any(), isNull(), any(), any(), isNull(), any());
        verify(profileService, times(1)).toPublicResponse(any(), any());
    }

    @Test void pageBeyondTheEndDoesNotBuildCardsOrFetchLikes() throws Exception {
        candidates(List.of(profile(2L)));
        var result = discover(null, null, Integer.MAX_VALUE, 50);
        assertThat(result.items()).isEmpty();
        assertThat(result.hasNext()).isFalse();
        verifyNoInteractions(profileService, likes);
    }

    @Test void exactlyFullFinalPageDoesNotAdvertiseAnotherPage() throws Exception {
        List<Profile> values = new ArrayList<>();
        for (long userId = 2; userId <= 101; userId++) values.add(profile(userId));
        candidates(values);
        when(profileService.toPublicResponse(any(), isNull()))
                .thenAnswer(invocation -> response(invocation.getArgument(0)));

        var result = discover(null, null, 1, 50);

        assertThat(result.items()).extracting(card -> card.profile().userId())
                .containsExactlyElementsOf(values.subList(50, 100).stream().map(Profile::getUserId).toList());
        assertThat(result.hasNext()).isFalse();
        verify(profileService, times(50)).toPublicResponse(any(), any());
        verify(profiles, times(2)).findDiscoveryCandidates(anyLong(), any(), isNull(), any(), any(), isNull(), any());
    }

    @Test void lookAheadCrossesBatchBoundaryWithoutSkippingNextPage() throws Exception {
        List<Profile> values = new ArrayList<>();
        for (long userId = 2; userId <= 103; userId++) values.add(profile(userId));
        candidates(values);
        when(profileService.toPublicResponse(any(), isNull()))
                .thenAnswer(invocation -> response(invocation.getArgument(0)));

        var middle = discover(null, null, 1, 50);
        var last = discover(null, null, 2, 50);

        assertThat(middle.items()).extracting(card -> card.profile().userId())
                .containsExactlyElementsOf(values.subList(50, 100).stream().map(Profile::getUserId).toList());
        assertThat(middle.hasNext()).isTrue();
        assertThat(last.items()).extracting(card -> card.profile().userId()).containsExactly(102L, 103L);
        assertThat(last.hasNext()).isFalse();
    }

    @Test void emptyCandidatePoolDoesNotQueryBatchAssociations() throws Exception {
        candidates(List.of());

        var result = discover(null, null, 0, 20);

        assertThat(result.items()).isEmpty();
        assertThat(result.hasNext()).isFalse();
        verify(preferences, never()).findAllByUserIdIn(any());
        verifyNoInteractions(profileService, likes);
    }

    @Test void hiddenDistanceIsOmittedAfterDistanceCompatibilityChecks() throws Exception {
        Profile candidate = profile(2L);
        List<UserPreference> settings = candidates(List.of(candidate));
        settings.getFirst().setHideDistance(true);
        Profile owner = profiles.findByUserId(1L).orElseThrow();
        owner.setLatitude(BigDecimal.ZERO); owner.setLongitude(BigDecimal.ZERO);
        candidate.setLatitude(BigDecimal.ZERO); candidate.setLongitude(BigDecimal.ZERO);
        when(profileService.toPublicResponse(eq(candidate), isNull())).thenReturn(response(candidate));
        assertThat(service.discover(viewer, null, null, null, 5, null, 0, 20, null, null).items()).hasSize(1);
        verify(profileService).toPublicResponse(candidate, null);
    }

    @Test void hiddenDistanceDoesNotBypassDistanceFilter() throws Exception {
        Profile candidate = profile(2L);
        candidates(List.of(candidate)).getFirst().setHideDistance(true);
        Profile owner = profiles.findByUserId(1L).orElseThrow();
        owner.setLatitude(BigDecimal.ZERO); owner.setLongitude(BigDecimal.ZERO);
        candidate.setLatitude(BigDecimal.TEN); candidate.setLongitude(BigDecimal.TEN);
        assertThat(service.discover(viewer, null, null, null, 5, null, 0, 20, null, null).items()).isEmpty();
        verifyNoInteractions(profileService);
    }

    private com.datingapp.dto.discovery.DiscoveryResponse discover(List<Long> interestIds, Integer active, int page, int size) {
        return service.discover(viewer,null,null,null,null,null,page,size,interestIds,active);
    }
    private List<UserPreference> candidates(List<Profile> values) throws Exception {
        Profile owner = profile(1L);
        when(profiles.findByUserId(1L)).thenReturn(Optional.of(owner));
        when(preferences.findByUserId(1L)).thenReturn(Optional.of(new UserPreference(owner.getUser())));
        when(profiles.findDiscoveryCandidates(eq(1L),eq(AccountStatus.ACTIVE),isNull(),any(),any(),isNull(),any()))
                .thenAnswer(invocation -> {
                    Pageable pageable = invocation.getArgument(6);
                    int start = (int) Math.min(pageable.getOffset(), values.size());
                    return values.subList(start, Math.min(start + pageable.getPageSize(), values.size()));
                });
        List<UserPreference> settings = values.stream().map(p -> new UserPreference(p.getUser())).toList();
        if (!settings.isEmpty()) {
            when(preferences.findAllByUserIdIn(any())).thenAnswer(invocation -> {
                Set<Long> ids = invocation.getArgument(0);
                return settings.stream().filter(preference -> ids.contains(preference.getUserId())).toList();
            });
        }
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
