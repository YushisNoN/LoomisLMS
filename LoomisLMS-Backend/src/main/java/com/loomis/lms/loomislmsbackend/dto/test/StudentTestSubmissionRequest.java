package com.loomis.lms.loomislmsbackend.dto.test;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;
import java.util.UUID;

public record StudentTestSubmissionRequest(@NotNull List<@NotNull @Valid Answer> answers) {

    public record Answer(
            @NotNull UUID questionId,
            List<@NotNull UUID> selectedOptionIds,
            String textAnswer
    ) {}
}
