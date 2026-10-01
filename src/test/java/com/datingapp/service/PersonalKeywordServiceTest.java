package com.datingapp.service;

import com.datingapp.entity.User;
import com.datingapp.entity.UserPreference;
import com.datingapp.exception.BadRequestException;
import com.datingapp.repository.UserPreferenceRepository;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class PersonalKeywordServiceTest {
    private final UserPreferenceRepository repository = mock(UserPreferenceRepository.class);
    private final PersonalKeywordService service = new PersonalKeywordService(repository);

    @Test void keywordMatchingIgnoresCaseAccentsAndPunctuation() {
        UserPreference pref = new UserPreference(new User("a@example.test", "hash"));
        pref.setBlockedKeywords("đầu tư\ncá cược");
        when(repository.findByUserId(2L)).thenReturn(Optional.of(pref));
        assertThatThrownBy(() -> service.assertAllowed(2L, "Hãy ĐẦU, TƯ hôm nay"))
                .isInstanceOf(BadRequestException.class).hasMessageNotContaining("đầu tư");
        assertThatThrownBy(() -> service.assertAllowed(2L, "ca cuoc"))
                .isInstanceOf(BadRequestException.class);
    }

    @Test void matchingUsesWholeWordsAndOnlyRecipientsList() {
        UserPreference pref = new UserPreference(new User("a@example.test", "hash"));
        pref.setBlockedKeywords("an"); when(repository.findByUserId(2L)).thenReturn(Optional.of(pref));
        assertThatCode(() -> service.assertAllowed(2L, "an toàn là quan trọng")).isInstanceOf(BadRequestException.class);
        assertThatCode(() -> service.assertAllowed(2L, "Bạn tên Lan")).doesNotThrowAnyException();
        verify(repository, times(2)).findByUserId(2L);
    }

    @Test void savingNormalizesSeparatorsPreservesOtherSettingsAndSupportsClearing() {
        UserPreference pref = new UserPreference(new User("a@example.test", "hash"));
        pref.setMinAge((short) 25); pref.setNotifyMessages(false);
        when(repository.findByUserId(2L)).thenReturn(Optional.of(pref));
        assertThat(service.save(2L, "  Một, Hai\nMột  ")).containsExactly("Một", "Hai");
        assertThat(pref.getMinAge()).isEqualTo((short) 25); assertThat(pref.getNotifyMessages()).isFalse();
        service.save(2L, ""); assertThat(pref.getBlockedKeywords()).isEmpty();
    }

    @Test void rejectsUnboundedOrEmptyNormalizedTerms() {
        assertThatThrownBy(() -> service.save(2L, "x".repeat(1001))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.save(2L, "😀")).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(repository);
    }
}
