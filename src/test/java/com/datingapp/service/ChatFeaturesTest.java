package com.datingapp.service;

import com.datingapp.entity.*;
import com.datingapp.entity.enums.*;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.*;
import com.datingapp.security.DatingUserPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.SliceImpl;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ChatFeaturesTest {
    @Mock InteractionPolicy policy;
    @Mock MessageRepository messages;
    @Mock MessageReactionRepository reactions;
    @Mock PersonalKeywordService keywords;
    @InjectMocks ChatService service;
    private final DatingUserPrincipal viewer = new DatingUserPrincipal(1L, "one@example.test", "hash", AccountStatus.ACTIVE);
    private User one, two;
    private Match match;

    @BeforeEach void setup() throws Exception {
        one = id(new User("one@example.test", "hash"), 1L);
        two = id(new User("two@example.test", "hash"), 2L);
        match = id(new Match(one, two, MatchSource.MUTUAL_LIKE), 10L);
    }

    @Test void authorizationRunsBeforeAnySearchContextOrSuggestionRead() {
        when(policy.requireActiveMatch(10L, 1L)).thenThrow(new NotFoundException("Không tìm thấy"));
        assertThatThrownBy(() -> service.search(viewer, 10L, "hello", 0, 12)).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.context(viewer, 10L, 4L)).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.icebreakers(viewer, 10L)).isInstanceOf(NotFoundException.class);
        verifyNoInteractions(messages, reactions, keywords);
    }

    @Test void boundedQueryAndPageRejectInvalidRequestsBeforeReadingMessages() {
        for (String query : List.of("x", " ", "x".repeat(121), "hello\nworld")) {
            assertThatThrownBy(() -> service.search(viewer, 10L, query, 0, 12)).isInstanceOf(BadRequestException.class);
        }
        assertThatThrownBy(() -> service.search(viewer, 10L, "hello", -1, 12)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.search(viewer, 10L, "hello", 0, 21)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(messages, reactions, keywords);
    }

    @Test void searchFiltersPrivateIncomingKeywordsBeforeVisiblePaginationAndCrossesCandidateBatches() throws Exception {
        when(keywords.list(1L)).thenReturn(List.of("cấm"));
        Message hidden = message(9, two, "Từ CẤM %_"), own = message(8, one, "Từ cấm %_");
        Message first = message(7, two, "Tỷ lệ %_ hôm nay"), second = message(6, one, "Có %_ ký tự"), third = message(5, two, "Xin chào %_");
        when(messages.searchLiteral(10L, "%_", PageRequest.of(0, 100)))
                .thenReturn(new SliceImpl<>(List.of(hidden, own, first), PageRequest.of(0,100), true));
        when(messages.searchLiteral(10L, "%_", PageRequest.of(1, 100)))
                .thenReturn(new SliceImpl<>(List.of(second, third), PageRequest.of(1,100), false));
        var result = service.search(viewer, 10L, "  %_  ", 1, 1);
        assertThat(result.items()).extracting(item -> item.id()).containsExactly(7L);
        assertThat(result.hasNext()).isTrue();
        assertThat(result.page()).isEqualTo(1);
        verifyNoInteractions(reactions);
    }

    @Test void searchDoesNotReturnRecalledOrSensitivePayloadsAndBoundsExcerpt() throws Exception {
        Message recalled = message(9, two, "hello secret"); recalled.setRecalledAt(Instant.now());
        Message sensitive = message(8, two, "hello secret"); sensitive.setSensitive(true);
        Message visible = message(7, two, "x".repeat(200) + " hello " + "y".repeat(200));
        when(messages.searchLiteral(10L, "hello", PageRequest.of(0, 100)))
                .thenReturn(new SliceImpl<>(List.of(recalled, sensitive, visible)));
        var result = service.search(viewer, 10L, "hello", 0, 12);
        assertThat(result.items()).hasSize(1);
        assertThat(result.items().getFirst().excerpt()).contains("hello").hasSizeLessThanOrEqualTo(182);
        assertThat(result.hasNext()).isFalse();
    }

    @Test void contextKeepsChronologicalNeighborsBatchesReactionsAndRedactsHiddenReply() throws Exception {
        Message hidden = message(1, two, "Đừng tìm bí mật");
        Message target = message(2, one, "Có thể tìm tin này"); target.setReplyTo(hidden);
        Message next = message(3, two, "Tìm tiếp");
        when(keywords.list(1L)).thenReturn(List.of("bí mật"));
        when(messages.findById(2L)).thenReturn(Optional.of(target));
        when(messages.findByMatch_IdAndIdLessThanOrderByIdDesc(10L, 2L, PageRequest.of(0,8))).thenReturn(List.of(hidden));
        when(messages.findByMatch_IdAndIdGreaterThanOrderByIdAsc(10L, 2L, PageRequest.of(0,8))).thenReturn(List.of(next));
        when(reactions.findByMessage_IdIn(List.of(2L,3L))).thenReturn(List.of(new MessageReaction(next, one, "❤️")));
        var result = service.context(viewer, 10L, 2L);
        assertThat(result.items()).extracting(item -> item.id()).containsExactly(2L,3L);
        assertThat(result.items().getFirst().replyTo().excerpt()).doesNotContain("bí mật");
        assertThat(result.items().getLast().reactions()).hasSize(1);
        verify(reactions, times(1)).findByMessage_IdIn(any());
        verify(messages, never()).findByIdForUpdate(any());
    }

    @Test void contextDoesNotExposeMessageFromAnotherMatchOrWithdrawnSearchResult() throws Exception {
        Message target = message(2, two, "hello");
        target.setMatch(id(new Match(one, two, MatchSource.MUTUAL_LIKE), 99L));
        when(messages.findById(2L)).thenReturn(Optional.of(target));
        assertThatThrownBy(() -> service.context(viewer, 10L, 2L)).isInstanceOf(NotFoundException.class);
        target.setMatch(match); target.setRecalledAt(Instant.now());
        assertThatThrownBy(() -> service.context(viewer, 10L, 2L)).isInstanceOf(NotFoundException.class);
        verifyNoInteractions(reactions);
    }

    @Test void icebreakersUseRealSharedInterestIdsAndDoNotWriteOrPublish() throws Exception {
        when(policy.requireActiveMatch(10L, 1L)).thenReturn(match);
        Profile ours = new Profile(one), theirs = new Profile(two); one.setProfile(ours); two.setProfile(theirs);
        ours.getInterests().add(id(new Interest("Âm nhạc"), 4L));
        ours.getInterests().add(id(new Interest("Du lịch"), 5L));
        theirs.getInterests().add(id(new Interest("Âm nhạc"), 4L));
        theirs.getInterests().add(id(new Interest("Cà phê"), 6L));
        var result = service.icebreakers(viewer, 10L);
        assertThat(result.sharedInterests()).containsExactly("Âm nhạc");
        assertThat(result.suggestions()).hasSize(1);
        assertThat(result.suggestions().getFirst()).contains("Âm nhạc").doesNotContain("Du lịch", "Cà phê");
        verifyNoInteractions(messages, reactions);
    }

    @Test void noSharedInterestsUsesNeutralSuggestionsWithoutInventingCommonality() {
        when(policy.requireActiveMatch(10L, 1L)).thenReturn(match);
        when(keywords.list(2L)).thenReturn(List.of("vui"));
        var result = service.icebreakers(viewer, 10L);
        assertThat(result.sharedInterests()).isEmpty();
        assertThat(result.suggestions()).hasSize(2).allMatch(value -> !value.contains("vui") && !value.contains("cùng thích"));
    }

    private Message message(long messageId, User sender, String content) throws Exception {
        Message message = id(new Message(match, sender, UUID.randomUUID(), MessageType.TEXT, content), messageId);
        message.setCreatedAt(Instant.ofEpochSecond(messageId)); return message;
    }
    private static <T> T id(T entity, Long id) throws Exception {
        var field = entity.getClass().getDeclaredField("id"); field.setAccessible(true); field.set(entity, id); return entity;
    }
}
