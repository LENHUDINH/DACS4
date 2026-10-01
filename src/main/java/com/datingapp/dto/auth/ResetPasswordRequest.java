package com.datingapp.dto.auth;

public record ResetPasswordRequest(String token, String newPassword, String confirmPassword) {
}
