package com.datingapp.service;

import com.datingapp.dto.chat.ChatSendRequest;
import com.datingapp.entity.*;
import com.datingapp.entity.enums.*;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.*;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.websocket.MessageUpdatedEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ChatActionsTest {
    @Mock UserRepository users;
    @Mock MatchRepository matches;
    @Mock MessageRepository messages;
    @Mock MessageReactionRepository reactions;
    @Mock InteractionPolicy policy;
    @Mock NotificationService notifications;
    @Mock ApplicationEventPublisher events;
    @Mock ContentModerationService moderation;
    @Mock ChatTimelineRepository timeline;
    @Mock CallRepository calls;
    @Mock PersonalKeywordService keywords;
    @InjectMocks ChatService service;

    User one, two;
    Match match;
    Message message;
    DatingUserPrincipal viewer = new DatingUserPrincipal(1L, "one@example.test", "hash", AccountStatus.ACTIVE);

    @BeforeEach
    void setup() throws Exception {
        one = id(new User("one@example.test", "hash"), 1L);
        two = id(new User("two@example.test", "hash"), 2L);
        match = id(new Match(one, two, MatchSource.MUTUAL_LIKE), 10L);
        message = id(new Message(match, one, UUID.randomUUID(), MessageType.TEXT, "Bí mật"), 20L);
        message.setCreatedAt(Instant.now().minusSeconds(30));
    }

    void allow() {
        when(policy.requireActiveMatch(10L, 1L)).thenReturn(match);
        when(messages.findByIdForUpdate(20L)).thenReturn(Optional.of(message));
    }

    @Test void recallHidesPayloadUnpinsAndNotifiesBothParticipants() {
        allow(); message.setPinned(true);
        var response = service.recall(viewer, 10L, 20L);
        assertThat(response.recalledAt()).isNotNull();
        assertThat(response.content()).isNull();
        assertThat(response.pinned()).isFalse();
        assertThat(response.reactions()).isEmpty();
        verify(events).publishEvent(new MessageUpdatedEvent("1", response));
        verify(events).publishEvent(new MessageUpdatedEvent("2", response));
    }

    @Test void cannotRecallAnotherPersonsMessage() {
        allow(); message.setSender(two);
        assertThatThrownBy(() -> service.recall(viewer, 10L, 20L)).isInstanceOf(BadRequestException.class);
        verify(messages, never()).saveAndFlush(any()); verifyNoInteractions(events);
    }

    @Test void recallExpiresAfterFiveMinutes() {
        allow(); message.setCreatedAt(Instant.now().minusSeconds(301));
        assertThatThrownBy(() -> service.recall(viewer, 10L, 20L)).isInstanceOf(BadRequestException.class);
        assertThat(message.getRecalledAt()).isNull(); verifyNoInteractions(events);
    }

    @Test void cannotPinMessageFromAnotherConversation() throws Exception {
        allow(); message.setMatch(id(new Match(one, two, MatchSource.MUTUAL_LIKE), 99L));
        assertThatThrownBy(() -> service.pin(viewer, 10L, 20L, true)).isInstanceOf(NotFoundException.class);
        verifyNoInteractions(events);
    }

    @Test void cannotPinOrReactToRecalledMessage() {
        allow(); message.setRecalledAt(Instant.now());
        assertThatThrownBy(() -> service.pin(viewer, 10L, 20L, true)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.react(viewer, 10L, 20L, "❤️")).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(events, reactions);
    }

    @Test void recalledMediaAndLocationsNeverLeakThroughResponse() {
        message.setMediaFile(new MediaFile(UUID.randomUUID()));
        message.setLatitude(BigDecimal.ONE); message.setLongitude(BigDecimal.TEN);
        message.setLocationLabel("Nhà riêng"); message.setSensitive(true); message.setModerationNote("secret");
        message.setRecalledAt(Instant.now());
        var result = service.toResponse(message);
        assertThat(result.mediaId()).isNull(); assertThat(result.mediaUrl()).isNull();
        assertThat(result.latitude()).isNull(); assertThat(result.longitude()).isNull();
        assertThat(result.locationLabel()).isNull(); assertThat(result.moderationNote()).isNull();
    }

    @Test void replyPreviewReflectsRecallInsteadOfKeepingOriginalText() throws Exception {
        Message reply = id(new Message(match, two, UUID.randomUUID(), MessageType.TEXT, "Trả lời"), 21L);
        reply.setReplyTo(message);
        assertThat(service.toResponse(reply).replyTo().excerpt()).isEqualTo("Bí mật");
        message.setRecalledAt(Instant.now());
        assertThat(service.toResponse(reply).replyTo().excerpt()).isEqualTo("Tin nhắn đã thu hồi");
        assertThat(service.toResponse(reply).replyTo().recalled()).isTrue();
    }

    @Test void sendRejectsReplyAcrossConversationBoundary() throws Exception {
        allow(); message.setMatch(id(new Match(one, two, MatchSource.MUTUAL_LIKE), 99L));
        when(moderation.check("Chào bạn")).thenReturn(ContentModerationService.Verdict.allowed());
        assertThatThrownBy(() -> service.sendText(viewer, new ChatSendRequest(10L, UUID.randomUUID(), "Chào bạn", 20L)))
                .isInstanceOf(NotFoundException.class);
        verify(messages, never()).saveAndFlush(any());
    }

    @Test void keywordCheckHappensBeforeMessageIsStored() {
        when(policy.requireActiveMatch(10L, 1L)).thenReturn(match);
        when(moderation.check("Cấm")).thenReturn(ContentModerationService.Verdict.allowed());
        doThrow(new BadRequestException("blocked")).when(keywords).assertAllowed(2L, "Cấm");
        assertThatThrownBy(() -> service.sendText(viewer, new ChatSendRequest(10L, UUID.randomUUID(), "Cấm")))
                .isInstanceOf(BadRequestException.class);
        verify(messages, never()).saveAndFlush(any()); verifyNoInteractions(events, notifications);
    }

    @Test void outsiderCannotReadPins() {
        when(policy.requireActiveMatch(10L, 1L)).thenThrow(new NotFoundException("Không tìm thấy"));
        assertThatThrownBy(() -> service.pinned(viewer, 10L)).isInstanceOf(NotFoundException.class);
        verifyNoInteractions(messages);
    }

    @Test void pinnedMessagesLoadReactionsInOneBatch() throws Exception {
        Message other = id(new Message(match, two, UUID.randomUUID(), MessageType.TEXT, "Chào bạn"), 21L);
        when(policy.requireActiveMatch(10L, 1L)).thenReturn(match);
        when(messages.findByMatch_IdAndPinnedTrueAndRecalledAtIsNullOrderByIdDesc(10L))
                .thenReturn(List.of(other, message));
        when(reactions.findByMessage_IdIn(List.of(21L, 20L)))
                .thenReturn(List.of(new MessageReaction(message, two, "❤️")));

        var result = service.pinned(viewer, 10L);

        assertThat(result).extracting(response -> response.id()).containsExactly(21L, 20L);
        assertThat(result.getFirst().reactions()).isEmpty();
        assertThat(result.getLast().reactions()).hasSize(1);
        verify(reactions, times(1)).findByMessage_IdIn(any());
    }

    private static <T> T id(T entity, Long id) throws Exception {
        var field = entity.getClass().getDeclaredField("id"); field.setAccessible(true); field.set(entity, id); return entity;
    }
}
