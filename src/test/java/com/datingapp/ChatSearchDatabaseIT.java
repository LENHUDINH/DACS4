package com.datingapp;

import com.datingapp.entity.*;
import com.datingapp.entity.enums.*;
import com.datingapp.exception.ConflictException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.ChatService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;

/** Ephemeral fixtures roll back, and the initializer forbids connecting to the normal app schema. */
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ContextConfiguration(initializers = IntegrationDatabaseGuard.class)
@Transactional
class ChatSearchDatabaseIT {
    @Autowired EntityManager em;
    @Autowired ChatService chat;
    private User self, other, outsider;
    private Match match;
    private DatingUserPrincipal viewer;

    @BeforeEach void setup() {
        self = user(); other = user(); outsider = user();
        match = new Match(self, other, MatchSource.MUTUAL_LIKE); em.persist(match);
        viewer = new DatingUserPrincipal(self.getId(), self.getEmail(), "hash", AccountStatus.ACTIVE);
    }

    @Test void literalWildcardsRecallSensitiveAndVisiblePaginationWorkOnMariaDb() {
        Message old = message(self, "Giảm %_! hôm nay");
        message(other, "Từ bất kỳ hoàn toàn không giống");
        Message newest = message(other, "Cũng có %_! ở đây");
        Message recalled = message(other, "Thu hồi %_!"); recalled.setRecalledAt(Instant.now());
        Message sensitive = message(other, "Ẩn %_!"); sensitive.setSensitive(true);
        em.flush(); em.clear();
        var first = chat.search(viewer, match.getId(), "%_!", 0, 1);
        assertThat(first.items()).extracting(item -> item.id()).containsExactly(newest.getId());
        assertThat(first.hasNext()).isTrue();
        var second = chat.search(viewer, match.getId(), "%_!", 1, 1);
        assertThat(second.items()).extracting(item -> item.id()).containsExactly(old.getId());
        assertThat(second.hasNext()).isFalse();
        assertThat(chat.context(viewer, match.getId(), old.getId()).items())
                .extracting(item -> item.id()).contains(old.getId(), newest.getId());
        assertThatThrownBy(() -> chat.context(viewer, match.getId(), recalled.getId())).isInstanceOf(NotFoundException.class);
    }

    @Test void currentKeywordPreferencesHideIncomingResultsAndContextsButNotOwnText() {
        UserPreference preference = new UserPreference(self); preference.setBlockedKeywords("bí mật"); em.persist(preference);
        Message hidden = message(other, "Tìm Bí Mật trong đoạn chat");
        Message own = message(self, "Tìm bí mật do mình viết");
        Message allowed = message(other, "Tìm một điều vui");
        em.flush(); em.clear();
        var result = chat.search(viewer, match.getId(), "Tìm", 0, 2);
        assertThat(result.items()).extracting(item -> item.id()).containsExactly(allowed.getId(), own.getId());
        assertThat(result.hasNext()).isFalse();
        assertThat(chat.context(viewer, match.getId(), own.getId()).items()).extracting(item -> item.id()).doesNotContain(hidden.getId());
        assertThatThrownBy(() -> chat.context(viewer, match.getId(), hidden.getId())).isInstanceOf(NotFoundException.class);
    }

    @Test void outsidersAndBlockedMembersCannotReadSearchContextOrIcebreakers() {
        Message target = message(self, "Tin để tìm"); em.flush();
        var denied = new DatingUserPrincipal(outsider.getId(), outsider.getEmail(), "hash", AccountStatus.ACTIVE);
        assertThatThrownBy(() -> chat.search(denied, match.getId(), "Tin", 0, 12)).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> chat.context(denied, match.getId(), target.getId())).isInstanceOf(NotFoundException.class);
        em.persist(new Block(other, self)); em.flush();
        assertThatThrownBy(() -> chat.search(viewer, match.getId(), "Tin", 0, 12)).isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> chat.context(viewer, match.getId(), target.getId())).isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> chat.icebreakers(viewer, match.getId())).isInstanceOf(ConflictException.class);
    }

    private User user() { var user = new User(UUID.randomUUID() + "@example.test", "hash"); em.persist(user); return user; }
    private Message message(User sender, String text) {
        var message = new Message(match, sender, UUID.randomUUID(), MessageType.TEXT, text); em.persist(message); return message;
    }
}
