package com.datingapp;

import org.junit.jupiter.api.Test;
import org.springframework.context.support.GenericApplicationContext;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class IntegrationDatabaseGuardTest {

    private final IntegrationDatabaseGuard guard = new IntegrationDatabaseGuard();

    @Test
    void acceptsOnlyDedicatedMariaDbTestSchema() {
        try (GenericApplicationContext context = contextWithUrl(
                "jdbc:mariadb://127.0.0.1:3308/dating_app_test?useUnicode=true")) {
            assertThatCode(() -> guard.initialize(context)).doesNotThrowAnyException();
        }
    }

    @Test
    void rejectsApplicationDatabaseAndOtherEngines() {
        for (String url : new String[]{
                "jdbc:mariadb://localhost:3306/dating_app",
                "jdbc:mysql://localhost:3306/dating_app_test",
                "jdbc:mariadb://localhost:3306/other_database"
        }) {
            try (GenericApplicationContext context = contextWithUrl(url)) {
                assertThatThrownBy(() -> guard.initialize(context))
                        .isInstanceOf(IllegalStateException.class)
                        .hasMessageContaining("dating_app_test");
            }
        }
    }

    @Test
    void rejectsMissingDatabaseUrl() {
        try (GenericApplicationContext context = contextWithUrl(null)) {
            assertThatThrownBy(() -> guard.initialize(context))
                    .isInstanceOf(IllegalStateException.class);
        }
    }

    private static GenericApplicationContext contextWithUrl(String url) {
        GenericApplicationContext context = new GenericApplicationContext();
        MockEnvironment environment = new MockEnvironment();
        if (url != null) {
            environment.setProperty("spring.datasource.url", url);
        }
        context.setEnvironment(environment);
        return context;
    }
}
