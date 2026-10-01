package com.datingapp.service;

import com.datingapp.entity.EmailOutbox;
import com.datingapp.repository.EmailOutboxRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Delivers account emails to the demo outbox or a configured SMTP server. */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final EmailOutboxRepository outboxRepository;
    private final JavaMailSender mailSender;
    private final boolean devMode;
    private final String publicUrl;
    private final String from;

    public EmailService(EmailOutboxRepository outboxRepository, ObjectProvider<JavaMailSender> mailSender,
                        @Value("${app.mail.dev-mode:true}") boolean devMode,
                        @Value("${app.public-url:http://localhost:8080}") String publicUrl,
                        @Value("${app.mail.from:}") String from) {
        this.outboxRepository = outboxRepository;
        this.mailSender = mailSender.getIfAvailable();
        this.devMode = devMode;
        this.publicUrl = publicUrl.replaceAll("/+$", "");
        this.from = from;
    }

    @Transactional
    public void send(String recipient, String subject, String body) {
        if (devMode) {
            outboxRepository.save(new EmailOutbox(recipient, subject, body));
            log.info("Email demo được lưu cho {} — {}", recipient, subject);
            return;
        }
        if (mailSender == null || from.isBlank()) {
            throw new IllegalStateException("SMTP chưa cấu hình: cần mail server và app.mail.from.");
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject(subject);
        message.setText(body.replace("/verify-email", publicUrl + "/verify-email")
                .replace("/reset-password", publicUrl + "/reset-password"));
        mailSender.send(message);
    }

    public boolean isDevMode() {
        return devMode;
    }
}
