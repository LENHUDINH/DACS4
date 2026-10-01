package com.datingapp.service;

import com.datingapp.dto.auth.AuthResponse;
import com.datingapp.dto.auth.RegisterRequest;
import com.datingapp.entity.User;
import com.datingapp.entity.UserPreference;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.ConflictException;
import com.datingapp.repository.UserPreferenceRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.nio.charset.StandardCharsets;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final UserPreferenceRepository preferenceRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    public AuthService(UserRepository userRepository,
                       UserPreferenceRepository preferenceRepository,
                       PasswordEncoder passwordEncoder,
                       AuditService auditService) {
        this.userRepository = userRepository;
        this.preferenceRepository = preferenceRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.email());
        if (!request.password().equals(request.passwordConfirmation())) {
            throw new BadRequestException("Mật khẩu xác nhận không khớp.");
        }
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new BadRequestException("Mật khẩu không được vượt quá 72 byte UTF-8.");
        }
        if (userRepository.existsByEmail(email)) {
            throw new ConflictException("Email đã được đăng ký.");
        }

        User user = new User(email, passwordEncoder.encode(request.password()));
        try {
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw new ConflictException("Email đã được đăng ký.");
        }

        preferenceRepository.save(new UserPreference(user));
        return toResponse(user);
    }

    @Transactional(readOnly = true)
    public AuthResponse currentUser(DatingUserPrincipal principal) {
        return new AuthResponse(principal.getUserId(), principal.getEmail(), principal.getStatus().name(),
                principal.getRole().name());
    }

    /** Changes the password after re-checking the current one. */
    @Transactional
    public void changePassword(DatingUserPrincipal principal, com.datingapp.dto.auth.ChangePasswordRequest request) {
        if (request.currentPassword() == null || request.newPassword() == null || request.confirmPassword() == null) {
            throw new BadRequestException("Vui lòng nhập đầy đủ thông tin mật khẩu.");
        }
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw new BadRequestException("Mật khẩu xác nhận không khớp.");
        }
        if (request.newPassword().length() < 8) {
            throw new BadRequestException("Mật khẩu mới cần ít nhất 8 ký tự.");
        }
        if (request.newPassword().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new BadRequestException("Mật khẩu không được vượt quá 72 byte UTF-8.");
        }
        User user = userRepository.findById(principal.getUserId())
                .orElseThrow(() -> new com.datingapp.exception.NotFoundException("Tài khoản không tồn tại."));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Mật khẩu hiện tại không đúng.");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Mật khẩu mới phải khác mật khẩu hiện tại.");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.saveAndFlush(user);
        auditService.record(principal.getUserId(), "PASSWORD_CHANGED", null, null);
    }

    public static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private AuthResponse toResponse(User user) {
        return new AuthResponse(user.getId(), user.getEmail(), user.getStatus().name(), user.getRole().name());
    }
}
