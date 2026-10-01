package com.datingapp.service;

import com.datingapp.exception.BadRequestException;
import com.datingapp.exception.NotFoundException;
import com.datingapp.repository.UserPreferenceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/** Blocks new incoming text without revealing the recipient's private keyword list. */
@Service
public class PersonalKeywordService {
    private final UserPreferenceRepository preferences;

    public PersonalKeywordService(UserPreferenceRepository preferences) { this.preferences = preferences; }

    @Transactional(readOnly = true)
    public List<String> list(Long userId) {
        return preferences.findByUserId(userId).map(p -> split(p.getBlockedKeywords())).orElse(List.of());
    }

    @Transactional
    public List<String> save(Long userId, String value) {
        if (value == null || value.length() > 1000) throw new BadRequestException("Danh sách tối đa 1000 ký tự.");
        List<String> terms = split(value);
        if (terms.size() > 20 || terms.stream().anyMatch(t -> t.length() > 50 || normalize(t).isBlank())) {
            throw new BadRequestException("Tối đa 20 từ/cụm từ, mỗi mục tối đa 50 ký tự và phải chứa chữ hoặc số.");
        }
        var preference = preferences.findByUserId(userId)
                .orElseThrow(() -> new NotFoundException("Thiết lập tài khoản không tồn tại."));
        preference.setBlockedKeywords(String.join("\n", terms));
        preferences.saveAndFlush(preference);
        return terms;
    }

    public void assertAllowed(Long recipientId, String content) {
        if (content == null || content.isBlank()) return;
        String text = " " + normalize(content) + " ";
        if (list(recipientId).stream().map(PersonalKeywordService::normalize)
                .filter(t -> !t.isBlank()).anyMatch(t -> text.contains(" " + t + " "))) {
            throw new BadRequestException("Tin nhắn không phù hợp với tùy chọn nhận tin của người nhận.");
        }
    }

    private static List<String> split(String value) {
        return value == null ? List.of() : Arrays.stream(value.split("[,\\r\\n]+"))
                .map(String::trim).filter(t -> !t.isBlank()).distinct().toList();
    }

    static String normalize(String value) {
        return Normalizer.normalize(value.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replace('đ', 'd')
                .replaceAll("[^\\p{L}\\p{N}]+", " ").trim().replaceAll("\\s+", " ");
    }
}
