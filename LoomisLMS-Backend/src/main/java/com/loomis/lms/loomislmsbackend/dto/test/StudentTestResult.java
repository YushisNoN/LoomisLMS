package com.loomis.lms.loomislmsbackend.dto.test;

import com.loomis.lms.loomislmsbackend.entity.TestAttempt;

import java.util.UUID;

public record StudentTestResult(UUID attemptId, int correctCount, int totalQuestions) {

    public static StudentTestResult from(TestAttempt attempt) {
        return new StudentTestResult(
                attempt.getId(), attempt.getCorrectCount(), attempt.getTotalQuestions()
        );
    }
}
