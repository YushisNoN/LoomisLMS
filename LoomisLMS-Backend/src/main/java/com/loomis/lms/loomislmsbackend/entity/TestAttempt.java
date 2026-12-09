package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "test_attempts")
@Getter
public class TestAttempt {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "task_id", nullable = false)
    private LessonTask task;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User student;

    @Column(nullable = false)
    private int correctCount;

    @Column(nullable = false)
    private int totalQuestions;

    @JdbcTypeCode(SqlTypes.JSON)
    private List<QuestionResult> questionResults;

    @Column(nullable = false, updatable = false)
    private Instant submittedAt;

    protected TestAttempt() {
    }

    public TestAttempt(LessonTask task, User student, List<QuestionResult> questionResults) {
        this.task = task;
        this.student = student;
        this.questionResults = List.copyOf(questionResults);
        this.correctCount = (int) questionResults.stream().filter(QuestionResult::correct).count();
        this.totalQuestions = questionResults.size();
        this.submittedAt = Instant.now();
    }

    public record QuestionResult(UUID questionId, String question, boolean correct, List<String> correctAnswers) {
    }
}
