package com.datingapp;

import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;

import java.util.regex.Pattern;

/** Prevents the integration profile from connecting to the developer's normal database. */
public final class IntegrationDatabaseGuard
        implements ApplicationContextInitializer<ConfigurableApplicationContext> {

    private static final Pattern ALLOWED_URL = Pattern.compile(
            "^jdbc:mariadb://[^/]+/dating_app_test(?:\\?.*)?$");

    @Override
    public void initialize(ConfigurableApplicationContext applicationContext) {
        String url = applicationContext.getEnvironment().getProperty("spring.datasource.url");
        if (url == null || !ALLOWED_URL.matcher(url).matches()) {
            throw new IllegalStateException(
                    "Integration tests may connect only to the dedicated dating_app_test MariaDB schema.");
        }
    }
}
