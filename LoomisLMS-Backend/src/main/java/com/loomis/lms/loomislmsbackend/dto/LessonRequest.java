package com.loomis.lms.loomislmsbackend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LessonRequest(
        @NotBlank(message = "Название урока не может быть пустым")
        @Size(max = 150, message = "Название урока слишком длинное")
        String title
) {}
