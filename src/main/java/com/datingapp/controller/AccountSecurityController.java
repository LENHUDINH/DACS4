package com.datingapp.controller;

import com.datingapp.dto.auth.TotpCodeRequest;
import com.datingapp.dto.security.AccountSecurityResponse;
import com.datingapp.dto.security.DevLinkResponse;
import com.datingapp.entity.User;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.UserRepository;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.AccountSecurityService;
import com.datingapp.service.EmailService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Self-service two-factor enrolment and email-verification status. */
@RestController
@RequestMapping("/api/account")
public class AccountSecurityController {

    private final AccountSecurityService accountSecurity;
    private final EmailService emailService;
    private final UserRepository userRepository;

    public AccountSecurityController(AccountSecurityService accountSecurity,
                                     EmailService emailService,
                                     UserRepository userRepository) {
        this.accountSecurity = accountSecurity;
        this.emailService = emailService;
        this.userRepository = userRepository;
    }

    @GetMapping("/security")
    public AccountSecurityResponse status(@AuthenticationPrincipal DatingUserPrincipal principal) {
        User user = require(principal);
        return new AccountSecurityResponse(Boolean.TRUE.equals(user.getEmailVerified()),
                Boolean.TRUE.equals(user.getTotpEnabled()));
    }

    /** Re-sends the verification email; in dev mode the link comes back in the response. */
    @PostMapping("/verification/resend")
    public DevLinkResponse resendVerification(@AuthenticationPrincipal DatingUserPrincipal principal) {
        User user = require(principal);
        String token = accountSecurity.sendVerification(user);
        String link = token == null ? null : "/verify-email?token=" + token;
        return new DevLinkResponse(emailService.isDevMode(), emailService.isDevMode() ? link : null);
    }

    @PostMapping("/2fa/setup")
    public AccountSecurityService.TotpSetup setup(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return accountSecurity.startTotp(principal);
    }

    @PostMapping("/2fa/enable")
    public java.util.List<String> enable(@AuthenticationPrincipal DatingUserPrincipal principal,
                       @RequestBody TotpCodeRequest request) {
        return accountSecurity.enableTotp(principal, request == null ? null : request.code());
    }

    @PostMapping("/2fa/backup-codes")
    public java.util.List<String> backupCodes(@AuthenticationPrincipal DatingUserPrincipal principal,
                                             @RequestBody TotpCodeRequest request) {
        return accountSecurity.regenerateBackupCodes(principal, request == null ? null : request.code());
    }

    @PostMapping("/2fa/disable")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void disable(@AuthenticationPrincipal DatingUserPrincipal principal,
                        @RequestBody TotpCodeRequest request) {
        accountSecurity.disableTotp(principal, request == null ? null : request.code());
    }

    private User require(DatingUserPrincipal principal) {
        return userRepository.findById(principal.getUserId())
                .orElseThrow(() -> new NotFoundException("Tài khoản không tồn tại."));
    }
}
