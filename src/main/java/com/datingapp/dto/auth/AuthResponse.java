package com.datingapp.dto.auth;

public record AuthResponse(Long userId, String email, String status, String role) {
}
