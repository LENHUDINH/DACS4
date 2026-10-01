package com.datingapp;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.ContextConfiguration;

import javax.sql.DataSource;
import jakarta.persistence.EntityManager;
import com.datingapp.entity.Call;
import com.datingapp.entity.Match;
import com.datingapp.entity.Message;
import com.datingapp.entity.User;
import com.datingapp.entity.enums.CallStatus;
import com.datingapp.entity.enums.CallType;
import com.datingapp.entity.enums.MatchSource;
import com.datingapp.entity.enums.MessageType;
import com.datingapp.repository.ChatTimelineRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.UUID;
import java.sql.Connection;
import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ContextConfiguration(initializers = IntegrationDatabaseGuard.class)
class DatabaseSchemaIT {

    @Autowired
    private DataSource dataSource;

    @Autowired private EntityManager entityManager;
    @Autowired private ChatTimelineRepository timeline;

    @Test
    @Transactional
    void pagesCallsAndMessagesTogetherUsingMariaDb() {
        User first = new User(UUID.randomUUID() + "@example.test", "hash");
        User second = new User(UUID.randomUUID() + "@example.test", "hash");
        entityManager.persist(first); entityManager.persist(second);
        Match match = new Match(first, second, MatchSource.MUTUAL_LIKE);
        entityManager.persist(match);
        Instant start = Instant.parse("2026-01-01T00:00:00Z");
        Message older = new Message(match, first, UUID.randomUUID(), MessageType.TEXT, "Trước cuộc gọi");
        older.setCreatedAt(start); entityManager.persist(older);
        Call missed = new Call(match, first, second, UUID.randomUUID(), CallType.VOICE);
        missed.setCreatedAt(start.plusSeconds(1)); missed.setEndedAt(start.plusSeconds(45));
        missed.setStatus(CallStatus.MISSED); entityManager.persist(missed);
        Message newer = new Message(match, second, UUID.randomUUID(), MessageType.TEXT, "Sau cuộc gọi");
        newer.setCreatedAt(start.plusSeconds(60)); entityManager.persist(newer);
        Call ringing = new Call(match, first, second, UUID.randomUUID(), CallType.VIDEO);
        entityManager.persist(ringing); entityManager.flush();

        var latest = timeline.findTimeline(match.getId(), PageRequest.of(0, 2));
        assertThat(latest.hasNext()).isTrue();
        assertThat(latest.getContent()).extracting(ChatTimelineRepository.Entry::getEntryType)
                .containsExactly("MESSAGE", "CALL");
        assertThat(latest.getContent()).extracting(ChatTimelineRepository.Entry::getId)
                .containsExactly(newer.getId(), missed.getId());
        var previous = timeline.findTimeline(match.getId(), PageRequest.of(1, 2));
        assertThat(previous.hasNext()).isFalse();
        assertThat(previous.getContent()).extracting(ChatTimelineRepository.Entry::getId)
                .containsExactly(older.getId());
    }

    @Test
    void connectsToDedicatedSchemaAndValidatesJpaMappings() throws SQLException {
        try (Connection connection = dataSource.getConnection()) {
            assertThat(connection.getCatalog()).isEqualTo("dating_app_test");
            assertThat(connection.getMetaData().getDatabaseProductName()).containsIgnoringCase("MariaDB");
        }
    }
}
