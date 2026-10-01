package com.datingapp.controller;

import com.datingapp.dto.auth.AuthResponse;
import com.datingapp.dto.auth.CsrfResponse;
import com.datingapp.dto.auth.RegisterRequest;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final com.datingapp.service.AccountSecurityService accountSecurity;
    private final com.datingapp.service.EmailService emailService;
    private final com.datingapp.repository.UserRepository userRepository;

    public AuthController(AuthService authService,
                          com.datingapp.service.AccountSecurityService accountSecurity,
                          com.datingapp.service.EmailService emailService,
                          com.datingapp.repository.UserRepository userRepository) {
        this.authService = authService;
        this.accountSecurity = accountSecurity;
        this.emailService = emailService;
        this.userRepository = userRepository;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse response = authService.register(request);
        // Sending the verification mail must never fail the registration itself.
        try {
            userRepository.findById(response.userId()).ifPresent(accountSecurity::sendVerification);
        } catch (RuntimeException ignored) {
            // The account exists; the user can request a new link from Settings.
        }
        return response;
    }

    @GetMapping("/me")
    public AuthResponse currentUser(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return authService.currentUser(principal);
    }

    @GetMapping("/csrf")
    public CsrfResponse csrf(CsrfToken token) {
        return new CsrfResponse(token.getToken(), token.getHeaderName(), token.getParameterName());
    }

    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@AuthenticationPrincipal DatingUserPrincipal principal,
                               @RequestBody com.datingapp.dto.auth.ChangePasswordRequest request) {
        authService.changePassword(principal, request);
    }

    /** Public: issues a reset link. Always 200 so the endpoint cannot enumerate emails. */
    @PostMapping("/forgot-password")
    public com.datingapp.dto.security.DevLinkResponse forgotPassword(
            @RequestBody com.datingapp.dto.auth.ForgotPasswordRequest request) {
        String token = accountSecurity.startPasswordReset(request == null ? null : request.email());
        boolean dev = emailService.isDevMode();
        return new com.datingapp.dto.security.DevLinkResponse(dev, dev && token != null
                ? "/reset-password?token=" + token : null);
    }

    @PostMapping("/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@RequestBody com.datingapp.dto.auth.ResetPasswordRequest request) {
        accountSecurity.resetPassword(request == null ? null : request.token(),
                request == null ? null : request.newPassword(),
                request == null ? null : request.confirmPassword());
    }

    @PostMapping("/verify-email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void verifyEmail(@RequestBody com.datingapp.dto.auth.VerifyEmailRequest request) {
        accountSecurity.verifyEmail(request == null ? null : request.token());
    }
}
