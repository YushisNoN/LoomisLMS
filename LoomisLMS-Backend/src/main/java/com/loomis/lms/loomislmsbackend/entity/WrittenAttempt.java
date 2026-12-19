package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

@Entity
@Getter
@Table(name = "written_attempts")
public class WrittenAttempt {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "task_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private LessonTask task;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User student;

    @Column(nullable = false, columnDefinition = "text")
    private String answer;
    private Boolean accepted;

    @Column(length = 2000)
    private String feedback;

    @Column(nullable = false, updatable = false)
    private Instant submittedAt = Instant.now();

    protected WrittenAttempt() {}

    public WrittenAttempt(LessonTask task, User student, String answer) {
        this.task = task;
        this.student = student;
        this.answer = answer;
    }

    public void grade(boolean accepted, String feedback) {
        this.accepted = accepted;
        this.feedback = feedback;
    }
}
