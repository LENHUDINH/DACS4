package com.datingapp.websocket;

import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.entity.enums.MatchingState;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.NoMatchAvailableException;
import com.datingapp.service.RandomMatchEligibility;
import com.datingapp.service.RandomMatchService;
import com.datingapp.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MatchingCoordinatorTest {

    @Mock
    private RandomMatchEligibility eligibility;
    @Mock
    private RandomMatchService randomMatchService;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private MatchingCoordinator coordinator;

    @BeforeEach
    void setUp() {
        when(messagingTemplateProvider.getObject()).thenReturn(messagingTemplate);
        coordinator = new MatchingCoordinator(eligibility, randomMatchService, userRepository,
                messagingTemplateProvider);
    }

    @Test
    void pairsCompatibleUsersOnceAndPublishesPrivateResults() {
        DatingUserPrincipal first = principal(1L);
        DatingUserPrincipal second = principal(2L);
        when(eligibility.isReady(1L)).thenReturn(true);
        when(eligibility.isReady(2L)).thenReturn(true);
        when(eligibility.canPair(1L, 2L)).thenReturn(true);
        when(randomMatchService.create(1L, 2L))
                .thenReturn(new RandomMatchService.RandomMatchResult(55L, 1L, 2L));

        var firstSearch = coordinator.start(first);
        var secondSearch = coordinator.start(second);

        assertThat(firstSearch.state()).isEqualTo(MatchingState.SEARCHING);
        assertThat(secondSearch.state()).isEqualTo(MatchingState.MATCH_FOUND);
        assertThat(coordinator.status(first).state()).isEqualTo(MatchingState.MATCH_FOUND);
        assertThat(coordinator.status(first).otherUserId()).isEqualTo(2L);
        assertThat(coordinator.status(second).otherUserId()).isEqualTo(1L);
        assertThat(coordinator.start(first).matchId()).isEqualTo(55L);
        verify(randomMatchService, times(1)).create(1L, 2L);

        ArgumentCaptor<MatchingEvent> events = ArgumentCaptor.forClass(MatchingEvent.class);
        verify(messagingTemplate, times(2)).convertAndSendToUser(
                anyString(), eq("/queue/matching"), events.capture());
        assertThat(events.getAllValues()).extracting(MatchingEvent::state)
                .containsOnly(MatchingState.MATCH_FOUND);
    }

    @Test
    void restoresBothSearchesWhenPairBecomesUnavailableThenRetries() {
        DatingUserPrincipal first = principal(1L);
        DatingUserPrincipal second = principal(2L);
        when(eligibility.isReady(1L)).thenReturn(true);
        when(eligibility.isReady(2L)).thenReturn(true);
        when(eligibility.canPair(1L, 2L)).thenReturn(true);
        when(randomMatchService.create(1L, 2L))
                .thenThrow(new NoMatchAvailableException("Pair is no longer eligible."))
                .thenReturn(new RandomMatchService.RandomMatchResult(56L, 1L, 2L));

        coordinator.start(first);
        var secondSearch = coordinator.start(second);

        assertThat(secondSearch.state()).isEqualTo(MatchingState.SEARCHING);
        assertThat(coordinator.status(first).state()).isEqualTo(MatchingState.SEARCHING);
        assertThat(coordinator.status(second).state()).isEqualTo(MatchingState.SEARCHING);

        coordinator.scheduledCleanup();

        assertThat(coordinator.status(first).state()).isEqualTo(MatchingState.MATCH_FOUND);
        assertThat(coordinator.status(second).state()).isEqualTo(MatchingState.MATCH_FOUND);
        verify(randomMatchService, times(2)).create(1L, 2L);
    }

    private static DatingUserPrincipal principal(Long userId) {
        return new DatingUserPrincipal(userId, userId + "@example.com", "hash", AccountStatus.ACTIVE);
    }
}
