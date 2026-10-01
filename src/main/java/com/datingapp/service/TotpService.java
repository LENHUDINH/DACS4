package com.datingapp.service;

import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;

/**
 * Time-based one-time passwords (RFC 6238: HMAC-SHA1, 6 digits, 30 second step).
 *
 * <p>Implemented directly so the project needs no extra dependency and stays fully
 * offline. The output is compatible with Google Authenticator, Authy, and 1Password.
 * Verification accepts the previous and next window to tolerate clock drift.
 */
@Service
public class TotpService {

    private static final String BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private static final int SECRET_BYTES = 20;
    private static final int STEP_SECONDS = 30;
    private static final int DIGITS = 6;
    private static final SecureRandom RANDOM = new SecureRandom();

    /** New random Base32 secret (160 bit, the size Google Authenticator expects). */
    public String generateSecret() {
        byte[] buffer = new byte[SECRET_BYTES];
        RANDOM.nextBytes(buffer);
        return base32Encode(buffer);
    }

    /** The otpauth:// URI encoded into the QR code shown during setup. */
    public String otpauthUrl(String secret, String account) {
        String issuer = "Hẹn Gặp";
        String label = issuer + ":" + (account == null || account.isBlank() ? "tài khoản" : account);
        return "otpauth://totp/" + urlEncode(label)
                + "?secret=" + secret
                + "&issuer=" + urlEncode(issuer)
                + "&algorithm=SHA1&digits=" + DIGITS + "&period=" + STEP_SECONDS;
    }

    /** True when the submitted code matches the current, previous, or next window. */
    public boolean verify(String secret, String code) {
        if (secret == null || code == null) {
            return false;
        }
        String normalized = code.replaceAll("\\s", "");
        if (normalized.length() != DIGITS || !normalized.chars().allMatch(Character::isDigit)) {
            return false;
        }
        try {
            byte[] key = base32Decode(secret);
            byte[] expected = normalized.getBytes(StandardCharsets.US_ASCII);
            long counter = System.currentTimeMillis() / 1000L / STEP_SECONDS;
            for (long drift = -1; drift <= 1; drift++) {
                byte[] candidate = generate(key, counter + drift).getBytes(StandardCharsets.US_ASCII);
                if (MessageDigest.isEqual(expected, candidate)) {
                    return true;
                }
            }
        } catch (RuntimeException ignored) {
            return false;
        }
        return false;
    }

    private String generate(byte[] key, long counter) {
        try {
            byte[] data = ByteBuffer.allocate(Long.BYTES).putLong(counter).array();
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key, "HmacSHA1"));
            byte[] hash = mac.doFinal(data);
            int offset = hash[hash.length - 1] & 0x0F;
            int binary = ((hash[offset] & 0x7F) << 24)
                    | ((hash[offset + 1] & 0xFF) << 16)
                    | ((hash[offset + 2] & 0xFF) << 8)
                    | (hash[offset + 3] & 0xFF);
            return String.format("%06d", binary % 1_000_000);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Không tạo được mã TOTP.", exception);
        }
    }

    private String base32Encode(byte[] data) {
        StringBuilder result = new StringBuilder();
        int buffer = 0;
        int bitsLeft = 0;
        for (byte value : data) {
            buffer = (buffer << 8) | (value & 0xFF);
            bitsLeft += 8;
            while (bitsLeft >= 5) {
                result.append(BASE32_ALPHABET.charAt((buffer >> (bitsLeft - 5)) & 0x1F));
                bitsLeft -= 5;
            }
        }
        if (bitsLeft > 0) {
            result.append(BASE32_ALPHABET.charAt((buffer << (5 - bitsLeft)) & 0x1F));
        }
        return result.toString();
    }

    private byte[] base32Decode(String value) {
        String normalized = value.trim().replace("=", "").replace(" ", "").toUpperCase(java.util.Locale.ROOT);
        int buffer = 0;
        int bitsLeft = 0;
        byte[] output = new byte[normalized.length() * 5 / 8];
        int index = 0;
        for (int i = 0; i < normalized.length(); i++) {
            int digit = BASE32_ALPHABET.indexOf(normalized.charAt(i));
            if (digit < 0) {
                throw new IllegalArgumentException("Ký tự Base32 không hợp lệ.");
            }
            buffer = (buffer << 5) | digit;
            bitsLeft += 5;
            if (bitsLeft >= 8) {
                output[index++] = (byte) ((buffer >> (bitsLeft - 8)) & 0xFF);
                bitsLeft -= 8;
            }
        }
        return output;
    }

    private String urlEncode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
