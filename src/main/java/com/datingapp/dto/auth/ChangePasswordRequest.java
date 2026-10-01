package com.datingapp.dto.auth;

public record ChangePasswordRequest(String currentPassword, String newPassword, String confirmPassword) {
}
