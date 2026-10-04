package com.datingapp.dto.profile;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
public record ProfileQuestionsRequest(
        @NotNull @Size(max = 3, message = "Chỉ được chọn tối đa 3 câu hỏi") List<@NotNull @Valid Answer> answers) {
    public record Answer(@NotBlank @Size(max = 40) String questionKey,
                         @NotBlank(message = "Câu trả lời không được để trống")
                         @Size(max = 180, message = "Câu trả lời tối đa 180 ký tự") String answer) {}
}
