package com.datingapp.service;

import com.datingapp.entity.AuthToken;
import com.datingapp.entity.User;
import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.AuthTokenRepository;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;

/** Email verification, password reset, and TOTP two-factor enrolment. */
@Service
public class AccountSecurityService {

    public static final String PURPOSE_VERIFY = "EMAIL_VERIFY";
    public static final String PURPOSE_RESET = "PASSWORD_RESET";
    public static final String PURPOSE_BACKUP = "TOTP_BACKUP";

    private static final Duration VERIFY_TTL = Duration.ofHours(24);
    private static final Duration RESET_TTL = Duration.ofMinutes(30);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final AuthTokenRepository tokenRepository;
    private final EmailService emailService;
    private final PasswordEncoder passwordEncoder;
    private final TotpService totpService;
    private final AuditService auditService;

    public AccountSecurityService(UserRepository userRepository,
                                  AuthTokenRepository tokenRepository,
                                  EmailService emailService,
                                  PasswordEncoder passwordEncoder,
                                  TotpService totpService,
                                  AuditService auditService) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.emailService = emailService;
        this.passwordEncoder = passwordEncoder;
        this.totpService = totpService;
        this.auditService = auditService;
    }

    // ---------- Email verification ----------

    /** Issues a verification link. The raw token is returned only in dev mode. */
    @Transactional
    public String sendVerification(User user) {
        if (Boolean.TRUE.equals(user.getEmailVerified())) {
            return null;
        }
        String token = issue(user, PURPOSE_VERIFY, VERIFY_TTL);
        emailService.send(user.getEmail(), "Xác thực email Hẹn Gặp",
                "Nhấn vào liên kết để xác thực email: /verify-email?token=" + token);
        return token;
    }

    @Transactional
    public void verifyEmail(String rawToken) {
        AuthToken token = consume(rawToken, PURPOSE_VERIFY, "Liên kết xác thực không hợp lệ hoặc đã hết hạn.");
        User user = token.getUser();
        user.setEmailVerified(true);
        userRepository.saveAndFlush(user);
        auditService.record(user.getId(), "EMAIL_VERIFIED", null, null);
    }

    // ---------- Password reset ----------

    /** Always succeeds from the caller's point of view to avoid revealing which emails exist. */
    @Transactional
    public String startPasswordReset(String rawEmail) {
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null) {
            return null;
        }
        String token = issue(user, PURPOSE_RESET, RESET_TTL);
        emailService.send(user.getEmail(), "Đặt lại mật khẩu Hẹn Gặp",
                "Liên kết đặt lại mật khẩu (hết hạn sau 30 phút): /reset-password?token=" + token);
        auditService.record(user.getId(), "PASSWORD_RESET_REQUESTED", null, null);
        return token;
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword, String confirmation) {
        if (newPassword == null || !newPassword.equals(confirmation)) {
            throw new BadRequestException("Hai mật khẩu chưa trùng nhau.");
        }
        if (newPassword.length() < 8) {
            throw new BadRequestException("Mật khẩu cần ít nhất 8 ký tự.");
        }
        if (newPassword.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new BadRequestException("Mật khẩu không được vượt quá 72 byte UTF-8.");
        }
        AuthToken token = consume(rawToken, PURPOSE_RESET, "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
        User user = token.getUser();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.saveAndFlush(user);
        auditService.record(user.getId(), "PASSWORD_RESET", null, null);
    }

    // ---------- TOTP two-factor ----------

    /** Starts enrolment: stores a pending secret and returns the QR payload. */
    @Transactional
    public TotpSetup startTotp(DatingUserPrincipal principal) {
        User user = requireUser(principal);
        if (Boolean.TRUE.equals(user.getTotpEnabled())) {
            throw new BadRequestException("Hãy tắt 2FA trước khi thiết lập lại.");
        }
        String secret = totpService.generateSecret();
        user.setTotpSecret(secret);
        user.setTotpEnabled(false);
        userRepository.saveAndFlush(user);
        return new TotpSetup(secret, totpService.otpauthUrl(secret, user.getEmail()));
    }

    @Transactional
    public java.util.List<String> enableTotp(DatingUserPrincipal principal, String code) {
        User user = requireUser(principal);
        if (Boolean.TRUE.equals(user.getTotpEnabled())) {
            throw new BadRequestException("2FA đã được bật. Dùng chức năng tạo lại mã dự phòng.");
        }
        if (user.getTotpSecret() == null || !totpService.verify(user.getTotpSecret(), code)) {
            throw new BadRequestException("Mã xác thực không đúng. Hãy thử lại.");
        }
        user.setTotpEnabled(true);
        userRepository.saveAndFlush(user);
        auditService.record(user.getId(), "TOTP_ENABLED", null, null);
        return issueBackupCodes(user);
    }

    @Transactional
    public void disableTotp(DatingUserPrincipal principal, String code) {
        User user = requireUser(principal);
        if (!Boolean.TRUE.equals(user.getTotpEnabled())) {
            return;
        }
        if (!verifySecondFactor(user, code)) {
            throw new BadRequestException("Mã xác thực không đúng.");
        }
        user.setTotpEnabled(false);
        user.setTotpSecret(null);
        tokenRepository.deleteByUser_IdAndPurpose(user.getId(), PURPOSE_BACKUP);
        userRepository.saveAndFlush(user);
        auditService.record(user.getId(), "TOTP_DISABLED", null, null);
    }

    /** Used by the login handler to enforce the second factor. */
    @Transactional(readOnly = true)
    public boolean requiresTotp(Long userId) {
        return userRepository.findById(userId)
                .map(user -> Boolean.TRUE.equals(user.getTotpEnabled()) && user.getTotpSecret() != null)
                .orElse(false);
    }

    @Transactional
    public boolean verifyTotpFor(Long userId, String code) {
        return userRepository.findByIdForUpdate(userId)
                .filter(user -> Boolean.TRUE.equals(user.getTotpEnabled()))
                .map(user -> verifySecondFactor(user, code))
                .orElse(false);
    }

    @Transactional
    public java.util.List<String> regenerateBackupCodes(DatingUserPrincipal principal, String code) {
        User user = requireUser(principal);
        if (!Boolean.TRUE.equals(user.getTotpEnabled()) || !verifySecondFactor(user, code)) {
            throw new BadRequestException("Nhập mã xác thực hợp lệ để tạo lại mã dự phòng.");
        }
        auditService.record(user.getId(), "TOTP_BACKUP_REGENERATED", null, null);
        return issueBackupCodes(user);
    }

    private java.util.List<String> issueBackupCodes(User user) {
        tokenRepository.deleteByUser_IdAndPurpose(user.getId(), PURPOSE_BACKUP);
        tokenRepository.flush();
        java.util.List<String> codes = new java.util.ArrayList<>();
        Instant expires = Instant.now().plus(Duration.ofDays(365));
        for (int i = 0; i < 10; i++) {
            byte[] random = new byte[10];
            RANDOM.nextBytes(random);
            String code = java.util.HexFormat.of().formatHex(random);
            codes.add(code);
            tokenRepository.save(new AuthToken(user, PURPOSE_BACKUP,
                    backupHash(user.getId(), code), expires));
        }
        return codes;
    }

    private boolean verifySecondFactor(User user, String code) {
        if (totpService.verify(user.getTotpSecret(), code)) return true;
        if (code == null) return false;
        String normalized = code.trim().toLowerCase(Locale.ROOT);
        if (!normalized.matches("[0-9a-f]{20}")) return false;
        AuthToken token = tokenRepository.findByTokenHash(backupHash(user.getId(), normalized))
                .filter(t -> PURPOSE_BACKUP.equals(t.getPurpose()))
                .filter(t -> user.getId().equals(t.getUser().getId()))
                .filter(t -> t.getUsedAt() == null && t.getExpiresAt().isAfter(Instant.now()))
                .orElse(null);
        if (token == null) return false;
        token.setUsedAt(Instant.now());
        tokenRepository.saveAndFlush(token);
        auditService.record(user.getId(), "TOTP_BACKUP_USED", null, null);
        return true;
    }

    private String backupHash(Long userId, String code) {
        return sha256Hex(PURPOSE_BACKUP + ":" + userId + ":" + code);
    }

    // ---------- helpers ----------

    private User requireUser(DatingUserPrincipal principal) {
        return userRepository.findByIdForUpdate(principal.getUserId())
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
    }

    private String issue(User user, String purpose, Duration ttl) {
        tokenRepository.deleteByUser_IdAndPurpose(user.getId(), purpose);
        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        tokenRepository.saveAndFlush(new AuthToken(user, purpose, sha256Hex(token), Instant.now().plus(ttl)));
        return token;
    }

    private AuthToken consume(String rawToken, String purpose, String failureMessage) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new BadRequestException(failureMessage);
        }
        AuthToken token = tokenRepository.findByTokenHash(sha256Hex(rawToken))
                .filter(candidate -> candidate.getPurpose().equals(purpose))
                .orElseThrow(() -> new BadRequestException(failureMessage));
        if (token.getUsedAt() != null || token.getExpiresAt().isBefore(Instant.now())) {
            throw new BadRequestException(failureMessage);
        }
        token.setUsedAt(Instant.now());
        tokenRepository.saveAndFlush(token);
        return token;
    }

    private String sha256Hex(String value) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("Thiếu thuật toán SHA-256.", exception);
        }
    }

    public record TotpSetup(String secret, String otpauthUrl) {
    }
}
