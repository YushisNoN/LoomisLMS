package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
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

    @Column(nullable = false, updatable = false)
    private Instant submittedAt;

    protected TestAttempt() {
    }

    public TestAttempt(LessonTask task, User student, int correctCount, int totalQuestions) {
        this.task = task;
        this.student = student;
        this.correctCount = correctCount;
        this.totalQuestions = totalQuestions;
        this.submittedAt = Instant.now();
    }
}
