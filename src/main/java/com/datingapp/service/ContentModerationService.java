package com.datingapp.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Vietnamese-aware content moderation for user-generated text.
 *
 * <p>Input is normalised first (lowercase, diacritics removed, common teencode and
 * leetspeak folded, repeated characters collapsed), then matched against word lists.
 * A match on the block list rejects the content; a match on the flag list lets it
 * through but marks it sensitive so the UI blurs it and an admin can review it.
 *
 * <p>Both lists can be extended without a code change:
 * {@code app.moderation.blocked-terms} and {@code app.moderation.flagged-terms}
 * accept comma-separated terms that are merged with the built-in defaults.
 */
@Service
public class ContentModerationService {

    /** Rejected outright: slurs and explicit solicitation used to harass. */
    private static final Set<String> DEFAULT_BLOCKED = Set.of(
            "dm", "dmm", "dit", "djt", "du me", "dume", "cac", "cak", "lon", "buoi",
            "cho chet", "suc vat", "do ngu", "thang ngu", "con di", "do cho",
            "hiep dam", "cuong hiep", "an loan");

    /** Allowed but marked sensitive: crude words, spam and off-platform lures. */
    private static final Set<String> DEFAULT_FLAGGED = Set.of(
            "ngu", "khon", "nham nhi", "tinh duc", "sex", "nude", "18+",
            "chuyen khoan", "chuyen tien", "nap the", "the cao", "banking",
            "telegram", "zalo rieng", "so dien thoai", "lien he rieng",
            "cam ket kiem tien", "dau tu sinh loi");

    private static final Pattern URL = Pattern.compile("(?i)\\b(https?://|www\\.)\\S+");
    private static final Pattern PHONE = Pattern.compile("(?:\\+?84|0)(?:\\d[ .-]?){8,10}\\d");
    private static final Pattern REPEATED = Pattern.compile("(.)\\1{2,}");
    private static final Pattern NON_WORD = Pattern.compile("[^a-z0-9\\s]");
    private static final Pattern SPACES = Pattern.compile("\\s+");

    private final Set<String> blockedTerms;
    private final Set<String> flaggedTerms;

    public ContentModerationService(
            @Value("${app.moderation.blocked-terms:}") String extraBlocked,
            @Value("${app.moderation.flagged-terms:}") String extraFlagged) {
        this.blockedTerms = merge(DEFAULT_BLOCKED, extraBlocked);
        this.flaggedTerms = merge(DEFAULT_FLAGGED, extraFlagged);
    }

    /** Outcome of a moderation check. */
    public record Verdict(boolean blocked, boolean sensitive, String reason) {
        public static Verdict allowed() {
            return new Verdict(false, false, null);
        }
    }

    public Verdict check(String text) {
        if (text == null || text.isBlank()) {
            return Verdict.allowed();
        }
        String normalized = normalize(text);
        for (String term : blockedTerms) {
            if (containsTerm(normalized, term)) {
                return new Verdict(true, true, "Nội dung chứa từ ngữ bị cấm.");
            }
        }
        for (String term : flaggedTerms) {
            if (containsTerm(normalized, term)) {
                return new Verdict(false, true, "Nội dung có thể nhạy cảm, đang chờ kiểm duyệt.");
            }
        }
        if (URL.matcher(text).find()) {
            return new Verdict(false, true, "Tin nhắn chứa liên kết ngoài.");
        }
        if (PHONE.matcher(text).find()) {
            return new Verdict(false, true, "Tin nhắn chứa số điện thoại.");
        }
        return Verdict.allowed();
    }

    /** Lowercases, strips diacritics, folds leetspeak, and collapses repeats. */
    String normalize(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        String decomposed = Normalizer.normalize(lower, Normalizer.Form.NFD);
        StringBuilder ascii = new StringBuilder(decomposed.length());
        for (int i = 0; i < decomposed.length(); i++) {
            char ch = decomposed.charAt(i);
            if (Character.getType(ch) == Character.NON_SPACING_MARK) {
                continue;
            }
            ascii.append(switch (ch) {
                case 'đ' -> 'd';
                case '0' -> 'o';
                case '1' -> 'i';
                case '3' -> 'e';
                case '4' -> 'a';
                case '5' -> 's';
                case '7' -> 't';
                case '@' -> 'a';
                case '$' -> 's';
                default -> ch;
            });
        }
        String cleaned = NON_WORD.matcher(ascii).replaceAll(" ");
        cleaned = REPEATED.matcher(cleaned).replaceAll("$1$1");
        return SPACES.matcher(cleaned).replaceAll(" ").trim();
    }

    /** Matches whole words, and phrases on word boundaries, to limit false positives. */
    private boolean containsTerm(String normalized, String term) {
        if (term.contains(" ")) {
            return normalized.contains(term);
        }
        int from = 0;
        while (true) {
            int index = normalized.indexOf(term, from);
            if (index < 0) {
                return false;
            }
            boolean startOk = index == 0 || normalized.charAt(index - 1) == ' ';
            int end = index + term.length();
            boolean endOk = end == normalized.length() || normalized.charAt(end) == ' ';
            if (startOk && endOk) {
                return true;
            }
            from = index + 1;
        }
    }

    private Set<String> merge(Set<String> defaults, String extra) {
        Set<String> merged = new LinkedHashSet<>(defaults);
        if (extra != null && !extra.isBlank()) {
            Arrays.stream(extra.split(","))
                    .map(String::trim)
                    .filter(value -> !value.isEmpty())
                    .map(value -> normalize(value))
                    .filter(value -> !value.isEmpty())
                    .forEach(merged::add);
        }
        return merged;
    }
}
