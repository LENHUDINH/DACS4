package com.datingapp.service;

import com.datingapp.dto.auth.AuthResponse;
import com.datingapp.dto.auth.RegisterRequest;
import com.datingapp.entity.User;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.ConflictException;
import com.datingapp.repository.UserPreferenceRepository;
import com.datingapp.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserPreferenceRepository preferenceRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private AuditService auditService;

    @Test
    void registerNormalizesEmailHashesPasswordAndCreatesPreferences() {
        AuthService service = new AuthService(userRepository, preferenceRepository, passwordEncoder, auditService);
        when(userRepository.existsByEmail("alice@example.com")).thenReturn(false);
        when(passwordEncoder.encode("password123")).thenReturn("bcrypt-hash");
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> {
            User user = invocation.getArgument(0);
            setIdForTest(user, 7L);
            return user;
        });

        AuthResponse response = service.register(new RegisterRequest(
                " Alice@Example.com ", "password123", "password123"));

        assertThat(response.userId()).isEqualTo(7L);
        assertThat(response.email()).isEqualTo("alice@example.com");
        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(userCaptor.capture());
        assertThat(userCaptor.getValue().getEmail()).isEqualTo("alice@example.com");
        assertThat(userCaptor.getValue().getPasswordHash()).isEqualTo("bcrypt-hash");
        verify(preferenceRepository).save(any());
    }

    @Test
    void registerRejectsMismatchedPasswordsBeforeWriting() {
        AuthService service = new AuthService(userRepository, preferenceRepository, passwordEncoder, auditService);

        assertThatThrownBy(() -> service.register(new RegisterRequest(
                "alice@example.com", "password123", "different123")))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void registerRejectsPasswordLongerThanBcryptUtf8Limit() {
        AuthService service = new AuthService(userRepository, preferenceRepository, passwordEncoder, auditService);
        String password = "😀".repeat(19);

        assertThatThrownBy(() -> service.register(new RegisterRequest(
                "alice@example.com", password, password)))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("72 byte");
        verifyNoInteractions(userRepository, preferenceRepository, passwordEncoder);
    }

    @Test
    void registerRejectsExistingEmail() {
        AuthService service = new AuthService(userRepository, preferenceRepository, passwordEncoder, auditService);
        when(userRepository.existsByEmail("alice@example.com")).thenReturn(true);

        assertThatThrownBy(() -> service.register(new RegisterRequest(
                "alice@example.com", "password123", "password123")))
                .isInstanceOf(ConflictException.class);
    }

    private static void setIdForTest(User user, Long id) {
        try {
            var field = User.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(user, id);
        } catch (ReflectiveOperationException exception) {
            throw new AssertionError(exception);
        }
    }
}
