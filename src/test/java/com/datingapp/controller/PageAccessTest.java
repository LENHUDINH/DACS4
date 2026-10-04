package com.datingapp.controller;

import com.datingapp.config.SecurityConfig;
import com.datingapp.security.CustomUserDetailsService;
import com.datingapp.security.RateLimitService;
import com.datingapp.service.AccountSecurityService;
import com.datingapp.service.AuditService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.core.Ordered;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.servlet.View;
import org.springframework.web.servlet.view.AbstractView;
import org.springframework.web.servlet.view.AbstractCachingViewResolver;

import java.util.Locale;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Exercises the real security chain without connecting to a database. */
@WebMvcTest(PageController.class)
@Import({SecurityConfig.class, PageAccessTest.Views.class})
class PageAccessTest {
    @Autowired MockMvc mvc;
    @MockitoBean CustomUserDetailsService users;
    @MockitoBean RateLimitService rateLimits;
    @MockitoBean AuditService audit;
    @MockitoBean AccountSecurityService accounts;

    @BeforeEach void allowNormalTraffic() {
        when(rateLimits.tryConsume(anyString(), anyInt(), any())).thenReturn(true);
    }

    @Test void anonymousVisitorCanSeeLandingAndAuthenticationPages() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk()).andExpect(view().name("landing"));
        mvc.perform(get("/login")).andExpect(status().isOk());
        mvc.perform(get("/register")).andExpect(status().isOk());
    }

    @Test void signedInVisitorGoesDirectlyToHomeAndCanResumeOnboarding() throws Exception {
        mvc.perform(get("/").with(user("member")))
                .andExpect(status().is3xxRedirection()).andExpect(redirectedUrl("/home"));
        mvc.perform(get("/onboarding").with(user("member")))
                .andExpect(status().isOk()).andExpect(view().name("onboarding"));
    }

    @Test void publicLandingDoesNotExposeAccountPagesOrApis() throws Exception {
        for (String path : new String[]{"/home", "/onboarding", "/profile", "/chat/1"}) {
            mvc.perform(get(path)).andExpect(status().is3xxRedirection())
                    .andExpect(redirectedUrl("http://localhost/login"));
        }
        for (String path : new String[]{"/api/profiles/me", "/api/onboarding/me",
                "/api/messages/1/search?q=hello", "/api/profiles/1/questions"}) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
    }

    @Test void mutationsStillRequireCsrf() throws Exception {
        mvc.perform(post("/api/auth/register").contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/auth/logout").with(user("member")))
                .andExpect(status().isForbidden());
    }

    @TestConfiguration
    static class Views {
        @Bean SecurityViewResolver securityTestViews() {
            return new SecurityViewResolver();
        }

        static class SecurityViewResolver extends AbstractCachingViewResolver implements Ordered {
                @Override public int getOrder() { return Ordered.HIGHEST_PRECEDENCE; }
                @Override protected View loadView(String name, Locale locale) {
                    if (name.startsWith("redirect:")) return new org.springframework.web.servlet.view.RedirectView(name.substring(9));
                    return new AbstractView() {
                        @Override protected void renderMergedOutputModel(Map<String, Object> model,
                                jakarta.servlet.http.HttpServletRequest request,
                                jakarta.servlet.http.HttpServletResponse response) throws Exception {
                            response.getWriter().write(name);
                        }
                    };
                }
        }
    }
}
