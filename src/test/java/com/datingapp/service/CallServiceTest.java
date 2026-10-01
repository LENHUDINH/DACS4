package com.datingapp.service;

import com.datingapp.entity.Call;
import com.datingapp.entity.Match;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.entity.enums.CallStatus;
import com.datingapp.entity.enums.CallType;
import com.datingapp.entity.enums.MatchSource;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.repository.CallRepository;
import com.datingapp.repository.MatchRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.websocket.CallDeliveryEvent;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.lang.reflect.Field;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CallServiceTest {

    @Mock
    private CallRepository callRepository;
    @Mock
    private MatchRepository matchRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private InteractionPolicy interactionPolicy;
    @Mock
    private NotificationService notificationService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @Test
    void callBecomesActiveOnlyAfterBothParticipantsReportConnected() throws Exception {
        User caller = user(1L);
        User callee = user(2L);
        Match match = new Match(caller, callee, MatchSource.MUTUAL_LIKE);
        setId(match, 10L);
        Call call = new Call(match, caller, callee, UUID.randomUUID(), CallType.VOICE);
        setId(call, 20L);
        call.setStatus(CallStatus.CONNECTING);
        when(callRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(call));

        CallService service = new CallService(callRepository, matchRepository, userRepository,
                interactionPolicy, notificationService, eventPublisher,
                "stun:stun.example.test:3478", "", "", "");

        service.connected(principal(1L), new com.datingapp.dto.call.CallActionRequest(20L));

        assertThat(call.getStatus()).isEqualTo(CallStatus.CONNECTING);
        assertThat(call.getConnectedAt()).isNull();
        verify(callRepository, never()).save(call);
        verify(eventPublisher, never()).publishEvent(any());

        service.connected(principal(2L), new com.datingapp.dto.call.CallActionRequest(20L));

        assertThat(call.getStatus()).isEqualTo(CallStatus.ACTIVE);
        assertThat(call.getConnectedAt()).isNotNull();
        verify(callRepository).save(call);
        ArgumentCaptor<CallDeliveryEvent> events = ArgumentCaptor.forClass(CallDeliveryEvent.class);
        verify(eventPublisher, times(2)).publishEvent(events.capture());
        assertThat(events.getAllValues()).extracting(CallDeliveryEvent::recipientPrincipalName)
                .containsExactlyInAnyOrder("1", "2");
        assertThat(events.getAllValues()).extracting(event -> event.callEvent().status())
                .containsOnly(CallStatus.ACTIVE);
    }

    private static DatingUserPrincipal principal(Long userId) {
        return new DatingUserPrincipal(userId, userId + "@example.com", "hash", AccountStatus.ACTIVE);
    }

    @Test
    void rejectionReleasesTheIncomingPanelInEveryCalleeTab() throws Exception {
        assertTerminalDelivery(false);
    }

    @Test
    void cancellationReleasesTheOutgoingPanelInEveryCallerTab() throws Exception {
        assertTerminalDelivery(true);
    }

    private void assertTerminalDelivery(boolean cancel) throws Exception {
        User caller = user(1L);
        User callee = user(2L);
        Match match = new Match(caller, callee, MatchSource.MUTUAL_LIKE);
        setId(match, 10L);
        Call call = new Call(match, caller, callee, UUID.randomUUID(), CallType.VOICE);
        setId(call, 20L);
        when(callRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(call));
        CallService service = new CallService(callRepository, matchRepository, userRepository,
                interactionPolicy, notificationService, eventPublisher, "", "", "", "");

        if (cancel) service.cancel(principal(1L), new com.datingapp.dto.call.CallActionRequest(20L));
        else service.reject(principal(2L), new com.datingapp.dto.call.CallActionRequest(20L));

        assertThat(call.getStatus()).isEqualTo(cancel ? CallStatus.CANCELLED : CallStatus.REJECTED);
        assertThat(call.getEndedAt()).isNotNull();
        ArgumentCaptor<CallDeliveryEvent> events = ArgumentCaptor.forClass(CallDeliveryEvent.class);
        verify(eventPublisher, times(2)).publishEvent(events.capture());
        assertThat(events.getAllValues()).extracting(CallDeliveryEvent::recipientPrincipalName)
                .containsExactlyInAnyOrder("1", "2");
        assertThat(events.getAllValues()).extracting(event -> event.callEvent().eventType())
                .containsOnly(cancel ? "CALL_CANCEL" : "CALL_REJECT");
    }

    private static User user(Long userId) throws Exception {
        User user = new User(userId + "@example.com", "hash");
        setId(user, userId);
        return user;
    }

    private static void setId(Object entity, Long id) throws Exception {
        Field idField = entity.getClass().getDeclaredField("id");
        idField.setAccessible(true);
        idField.set(entity, id);
    }
}
