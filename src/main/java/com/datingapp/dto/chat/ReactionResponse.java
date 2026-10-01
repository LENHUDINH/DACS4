package com.datingapp.dto.chat;

/** A single user's emoji reaction on a message. */
public record ReactionResponse(Long userId, String emoji) {
}
