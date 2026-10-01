package com.datingapp.dto.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "Email không được để trống")
        @Email(message = "Email không hợp lệ")
        @Size(max = 254, message = "Email tối đa 254 ký tự")
        String email,

        @NotBlank(message = "Mật khẩu không được để trống")
        @Size(min = 8, max = 72, message = "Mật khẩu phải dài từ 8 đến 72 ký tự")
        String password,

        @NotBlank(message = "Vui lòng xác nhận mật khẩu")
        @Size(min = 8, max = 72, message = "Mật khẩu xác nhận phải dài từ 8 đến 72 ký tự")
        String passwordConfirmation
) {
}
