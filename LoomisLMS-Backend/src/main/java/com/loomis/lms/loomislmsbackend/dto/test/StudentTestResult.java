package com.loomis.lms.loomislmsbackend.dto.test;

import com.loomis.lms.loomislmsbackend.entity.TestAttempt;
import com.loomis.lms.loomislmsbackend.entity.TestAttempt.QuestionResult;

import java.util.List;
import java.util.UUID;

public record StudentTestResult(
        UUID attemptId, int correctCount, int totalQuestions, List<QuestionResult> questionResults
) {

    public static StudentTestResult from(TestAttempt attempt) {
        return new StudentTestResult(
                attempt.getId(), attempt.getCorrectCount(), attempt.getTotalQuestions(),
                attempt.getQuestionResults() == null ? List.of() : attempt.getQuestionResults()
        );
    }

    public static StudentTestResult preview(List<QuestionResult> results) {
        int correctCount = (int) results.stream().filter(QuestionResult::correct).count();
        return new StudentTestResult(null, correctCount, results.size(), results);
    }
}
