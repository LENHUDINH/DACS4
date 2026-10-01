package com.datingapp.dto.security;

/** Returned only when app.mail.dev-mode is on, so the demo works without an SMTP server. */
public record DevLinkResponse(boolean devMode, String link) {
}
