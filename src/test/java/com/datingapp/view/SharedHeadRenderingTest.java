package com.datingapp.view;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockServletContext;
import org.thymeleaf.context.WebContext;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.FileTemplateResolver;
import org.thymeleaf.web.servlet.JakartaServletWebApplication;

import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Uses real fragment resolution: an element-name collision can load scripts twice. */
class SharedHeadRenderingTest {
    private SpringTemplateEngine engine;
    private WebContext context;

    @BeforeEach
    void useRepositoryTemplatesWithoutStartingTheApplication() {
        FileTemplateResolver resolver = new FileTemplateResolver();
        resolver.setPrefix(Path.of("src/main/resources/templates").toAbsolutePath() + "/");
        resolver.setSuffix(".html");
        resolver.setTemplateMode(TemplateMode.HTML);
        resolver.setCharacterEncoding("UTF-8");
        resolver.setCacheable(false);
        engine = new SpringTemplateEngine();
        engine.setTemplateResolver(resolver);

        MockServletContext servletContext = new MockServletContext();
        MockHttpServletRequest request = new MockHttpServletRequest(servletContext);
        MockHttpServletResponse response = new MockHttpServletResponse();
        var application = JakartaServletWebApplication.buildApplication(servletContext);
        context = new WebContext(application.buildExchange(request, response),
                Locale.forLanguageTag("vi"), Map.of("matchId", 1L, "callId", 2L,
                        "userId", 3L, "mode", "forgot", "token", "test-token"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"home", "onboarding", "discovery", "random-match", "matches",
            "likes", "notifications", "profile", "profile-edit", "public-profile",
            "settings", "admin", "chat", "call", "map"})
    void authenticatedPagesRenderEachSharedScriptAndThemeControlOnce(String template) {
        String html = engine.process(template, context);

        assertSharedScriptsOnce(html, template);
        assertEquals(1, Pattern.compile("\\bdata-theme-toggle(?:\\s|=|>)").matcher(html)
                .results().count(), template + " must contain one navbar theme control");
        assertTrue(html.contains("data-logout"), template + " must render the full navigation");
        assertEquals(1, scriptCount(html, "call.js"),
                template + " must retain authenticated head dependencies");
    }

    @ParameterizedTest
    @ValueSource(strings = {"landing", "login", "register"})
    void publicHeadStillRendersEachSharedScriptOnce(String template) {
        String html = engine.process(template, context);

        assertSharedScriptsOnce(html, template);
        assertEquals(0, scriptCount(html, "call.js"),
                template + " must retain its public head dependencies");
    }

    private static void assertSharedScriptsOnce(String html, String template) {
        assertEquals(1, scriptCount(html, "theme-boot.js"),
                template + " must initialize appearance only once");
        assertEquals(1, scriptCount(html, "motion.js"),
                template + " must initialize motion only once");
    }

    private static long scriptCount(String html, String filename) {
        return Pattern.compile("<script\\b[^>]*\\bsrc=[\"']/js/" + Pattern.quote(filename)
                + "(?:\\?[^\"']*)?[\"']").matcher(html).results().count();
    }
}
