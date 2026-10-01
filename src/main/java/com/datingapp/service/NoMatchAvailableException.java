package com.datingapp.service;

public class NoMatchAvailableException extends RuntimeException {

    public NoMatchAvailableException(String message) {
        super(message);
    }
}
