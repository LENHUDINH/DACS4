package com.datingapp.dto.profile;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Search, privacy, and notification preferences. Every field is optional so a
 * client can update one group of settings without resending the others.
 */
public record PreferenceRequest(
        @Min(value = 18, message = "Tuổi tối thiểu là 18")
        @Max(value = 120, message = "Tuổi tối đa là 120")
        Short minAge,

        @Min(value = 18, message = "Tuổi tối đa phải từ 18")
        @Max(value = 120, message = "Tuổi tối đa là 120")
        Short maxAge,

        Short maxDistanceKm,

        @Size(max = 120, message = "Khu vực tối đa 120 ký tự")
        String cityFilter,

        @Pattern(regexp = "ANY|MALE|FEMALE|OTHER", message = "Giới tính tìm kiếm không hợp lệ")
        String genderFilter,

        Boolean onlyWithPhoto,
        Boolean hideOnlineStatus,
        Boolean hideDistance,
        Boolean allowStrangerMessages,
        Boolean notifyLikes,
        Boolean notifyMatches,
        Boolean notifyMessages,
        Boolean notifyCalls,
        Boolean profilePaused
) {
}
