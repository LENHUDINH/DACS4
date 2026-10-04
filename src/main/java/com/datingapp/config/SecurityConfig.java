package com.datingapp.config;

import com.datingapp.security.CustomUserDetailsService;
import com.datingapp.security.JsonAuthenticationFailureHandler;
import com.datingapp.security.JsonAuthenticationSuccessHandler;
import com.datingapp.security.JsonLogoutSuccessHandler;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.util.matcher.AnyRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    CsrfTokenRepository csrfTokenRepository() {
        CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        repository.setCookieCustomizer(cookie -> cookie.sameSite("Lax"));
        return repository;
    }

    /** Tracks who is signed in so users can review and revoke their own sessions. */
    @Bean
    org.springframework.security.core.session.SessionRegistry sessionRegistry() {
        return new org.springframework.security.core.session.SessionRegistryImpl();
    }

    /** Keeps the registry in sync when the container destroys a session. */
    @Bean
    org.springframework.security.web.session.HttpSessionEventPublisher httpSessionEventPublisher() {
        return new org.springframework.security.web.session.HttpSessionEventPublisher();
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http,
                                             ObjectMapper objectMapper,
                                             CsrfTokenRepository csrfTokenRepository,
                                             CustomUserDetailsService userDetailsService,
                                             com.datingapp.security.RateLimitService rateLimitService,
                                             org.springframework.security.core.session.SessionRegistry sessionRegistry,
                                             com.datingapp.service.AuditService auditService,
                                             com.datingapp.service.AccountSecurityService accountSecurity) throws Exception {
        RequestMatcher apiMatcher = request -> request.getRequestURI().startsWith("/api/");
        AuthenticationEntryPoint apiEntryPoint = new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED);
        CsrfTokenRequestAttributeHandler csrfRequestHandler = new CsrfTokenRequestAttributeHandler();

        http
                .userDetailsService(userDetailsService)
                .headers(headers -> headers
                        .contentSecurityPolicy(csp -> csp.policyDirectives(String.join("; ",
                                "default-src 'self'",
                                "script-src 'self'",
                                "style-src 'self' 'unsafe-inline'",
                                "img-src 'self' data: blob: https://tile.openstreetmap.org",
                                "media-src 'self' blob:",
                                "font-src 'self' data:",
                                "connect-src 'self'",
                                "frame-ancestors 'none'",
                                "base-uri 'self'",
                                "form-action 'self'",
                                "object-src 'none'")))
                        .frameOptions(frame -> frame.deny())
                        .referrerPolicy(referrer -> referrer
                                .policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .permissionsPolicyHeader(permissions -> permissions
                                .policy("geolocation=(self), camera=(self), microphone=(self)"))
                        .httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .maxAgeInSeconds(31536000)))
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfTokenRepository)
                        .csrfTokenRequestHandler(csrfRequestHandler))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/", "/login", "/register", "/api/auth/register", "/api/auth/csrf",
                                "/api/auth/forgot-password", "/api/auth/reset-password", "/api/auth/verify-email",
                                "/verify-email", "/reset-password", "/forgot-password",
                                "/css/**", "/js/**", "/images/**", "/vendor/**", "/favicon.ico", "/error")
                        .permitAll()
                        .requestMatchers("/admin/**", "/api/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .formLogin(form -> form
                        .loginPage("/login")
                        .loginProcessingUrl("/api/auth/login")
                        .usernameParameter("email")
                        .passwordParameter("password")
                        .successHandler(new JsonAuthenticationSuccessHandler(objectMapper, rateLimitService, auditService, accountSecurity))
                        .failureHandler(new JsonAuthenticationFailureHandler(objectMapper, rateLimitService, auditService))
                        .permitAll())
                .logout(logout -> logout
                        .logoutUrl("/api/auth/logout")
                        .logoutSuccessHandler(new JsonLogoutSuccessHandler())
                        .invalidateHttpSession(true)
                        .clearAuthentication(true)
                        .deleteCookies("JSESSIONID", "XSRF-TOKEN")
                        .permitAll())
                .exceptionHandling(exception -> exception
                        .defaultAuthenticationEntryPointFor(apiEntryPoint, apiMatcher)
                        .defaultAuthenticationEntryPointFor(new LoginUrlAuthenticationEntryPoint("/login"), AnyRequestMatcher.INSTANCE))
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                        .sessionFixation(fixation -> fixation.migrateSession())
                        .maximumSessions(5)
                        .sessionRegistry(sessionRegistry))
                .addFilterBefore(new com.datingapp.security.RateLimitFilter(rateLimitService, objectMapper),
                        org.springframework.security.web.csrf.CsrfFilter.class);

        return http.build();
    }
}
