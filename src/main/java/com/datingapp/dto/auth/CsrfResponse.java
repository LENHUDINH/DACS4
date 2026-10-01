package com.datingapp.dto.auth;

public record CsrfResponse(String token, String headerName, String parameterName) {
}
