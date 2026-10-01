package com.datingapp.dto.profile;

import com.datingapp.entity.enums.Gender;
import com.datingapp.entity.enums.LocationSource;
import com.datingapp.entity.enums.LookingFor;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;

public record ProfileUpsertRequest(
        @NotBlank(message = "Họ tên không được để trống")
        @Size(max = 100, message = "Họ tên tối đa 100 ký tự")
        String fullName,

        @NotNull(message = "Ngày sinh không được để trống")
        @Past(message = "Ngày sinh phải ở trong quá khứ")
        LocalDate birthday,

        @NotNull(message = "Giới tính không được để trống")
        Gender gender,

        @NotNull(message = "Đối tượng tìm kiếm không được để trống")
        LookingFor lookingFor,

        Short heightCm,
        BigDecimal weightKg,

        @Size(max = 120, message = "Quê quán tối đa 120 ký tự")
        String hometown,

        @NotBlank(message = "Thành phố hiện tại không được để trống")
        @Size(max = 120, message = "Thành phố tối đa 120 ký tự")
        String currentCity,

        @DecimalMin(value = "-90.0", message = "Vĩ độ không hợp lệ")
        @DecimalMax(value = "90.0", message = "Vĩ độ không hợp lệ")
        BigDecimal latitude,

        @DecimalMin(value = "-180.0", message = "Kinh độ không hợp lệ")
        @DecimalMax(value = "180.0", message = "Kinh độ không hợp lệ")
        BigDecimal longitude,

        LocationSource locationSource,

        @Size(max = 1000, message = "Giới thiệu tối đa 1000 ký tự")
        String bio,

        @Size(max = 10, message = "Chỉ được chọn tối đa 10 sở thích")
        Set<Long> interestIds
) {
}
