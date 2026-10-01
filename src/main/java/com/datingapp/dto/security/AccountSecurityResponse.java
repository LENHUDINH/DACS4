package com.datingapp.dto.security;

public record AccountSecurityResponse(boolean emailVerified, boolean totpEnabled) {
}
