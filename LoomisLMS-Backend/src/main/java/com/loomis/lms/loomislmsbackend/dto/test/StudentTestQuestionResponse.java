package com.loomis.lms.loomislmsbackend.dto.test;

import com.loomis.lms.loomislmsbackend.entity.QuestionType;
import com.loomis.lms.loomislmsbackend.entity.TestQuestion;

import java.util.List;
import java.util.UUID;

public record StudentTestQuestionResponse(
        UUID id,
        String question,
        QuestionType type,
        List<Option> options
) {
    public record Option(UUID id, String text) {}

    public static StudentTestQuestionResponse from(TestQuestion question) {
        return new StudentTestQuestionResponse(
                question.getId(),
                question.getQuestion(),
                question.getType(),
                question.getOptions().stream()
                        .map(option -> new Option(option.getId(), option.getText()))
                        .toList()
        );
    }
}
