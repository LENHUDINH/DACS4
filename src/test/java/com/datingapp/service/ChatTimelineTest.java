package com.datingapp.service;

import com.datingapp.dto.call.CallResponse;
import com.datingapp.entity.*;
import com.datingapp.entity.enums.*;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.*;
import com.datingapp.security.DatingUserPrincipal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.SliceImpl;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ChatTimelineTest {
    @Mock private InteractionPolicy policy;
    @Mock private MessageRepository messages;
    @Mock private MessageReactionRepository reactions;
    @Mock private CallRepository calls;
    @Mock private ChatTimelineRepository timeline;
    @InjectMocks private ChatService service;
    private final DatingUserPrincipal viewer = new DatingUserPrincipal(1L, "one@example.test", "hash", AccountStatus.ACTIVE);

    @Test
    void combinedPageContainsPersistedCallsAndMessagesAndKeepsPagination() throws Exception {
        User one = id(new User("one@example.test", "hash"), 1L);
        User two = id(new User("two@example.test", "hash"), 2L);
        Match match = id(new Match(one, two, MatchSource.MUTUAL_LIKE), 10L);
        Message message = id(new Message(match, one, UUID.randomUUID(), MessageType.TEXT, "Xin chào"), 7L);
        message.setCreatedAt(Instant.parse("2026-09-29T00:00:00Z"));
        Call call = id(new Call(match, two, one, UUID.randomUUID(), CallType.VIDEO), 8L);
        call.setStatus(CallStatus.MISSED);
        call.setEndedAt(Instant.parse("2026-09-29T00:01:00Z"));
        var pageable = PageRequest.of(2, 40);
        when(timeline.findTimeline(10L, pageable)).thenReturn(new SliceImpl<>(List.of(entry(8L, "CALL"), entry(7L, "MESSAGE")), pageable, true));
        when(messages.findAllById(List.of(7L))).thenReturn(List.of(message));
        when(calls.findAllById(List.of(8L))).thenReturn(List.of(call));
        when(reactions.findByMessage_IdIn(List.of(7L))).thenReturn(List.of());

        var result = service.timeline(viewer, 10L, 2, 40);
        assertThat(result.hasNext()).isTrue();
        assertThat(result.items()).extracting(item -> item.content()).containsExactly("Xin chào");
        assertThat(result.calls()).hasSize(1);
        assertThat(result.calls().getFirst().status()).isEqualTo(CallStatus.MISSED);
        assertThat(result.calls().getFirst().otherUserId()).isEqualTo(2L);
        assertThat(result.calls().getFirst().durationSeconds()).isNull();
        verify(policy).requireActiveMatch(10L, 1L);
    }

    @Test
    void unauthorizedTimelineNeverReadsMessagesOrCalls() {
        when(policy.requireActiveMatch(10L, 1L)).thenThrow(new NotFoundException("Không tìm thấy kết nối"));
        assertThatThrownBy(() -> service.timeline(viewer, 10L, 0, 40)).isInstanceOf(NotFoundException.class);
        verifyNoInteractions(timeline, messages, calls, reactions);
    }

    @Test
    void durationExcludesRingingAndNeverMakesUpDurationForUnconnectedCalls() {
        Instant created = Instant.parse("2026-09-29T00:00:00Z");
        CallResponse connected = new CallResponse(1L, 10L, 1L, 2L, 2L, CallType.VOICE, CallStatus.ENDED,
                created, created.plusSeconds(40), created.plusSeconds(45), created.plusSeconds(200), "USER_ENDED");
        assertThat(connected.durationSeconds()).isEqualTo(155L);
        CallResponse missed = new CallResponse(2L, 10L, 1L, 2L, 2L, CallType.VOICE, CallStatus.MISSED,
                created, null, null, created.plusSeconds(45), "TIMEOUT");
        assertThat(missed.durationSeconds()).isNull();
    }

    private static ChatTimelineRepository.Entry entry(Long id, String type) {
        return new ChatTimelineRepository.Entry() {
            public Long getId() { return id; }
            public String getEntryType() { return type; }
        };
    }
    private static <T> T id(T entity, Long id) throws Exception {
        var field = entity.getClass().getDeclaredField("id"); field.setAccessible(true); field.set(entity, id); return entity;
    }
}
