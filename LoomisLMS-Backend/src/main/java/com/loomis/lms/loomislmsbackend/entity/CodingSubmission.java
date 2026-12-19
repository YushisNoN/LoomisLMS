package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "coding_submissions")
@Getter
public class CodingSubmission {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "task_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private LessonTask task;

    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String sourceCode;

    @Column(nullable = false, length = 30)
    private String languageId;

    @Column(nullable = false)
    private Integer runId;

    @Column(nullable = false, length = 40)
    private String status = "PENDING";

    @Column(columnDefinition = "TEXT")
    private String statusDetails;

    @Column(nullable = false, updatable = false)
    private Instant submittedAt = Instant.now();

    protected CodingSubmission() {}

    public CodingSubmission(LessonTask task, User student, String sourceCode, String languageId, Integer runId) {
        this.task = task;
        this.student = student;
        this.sourceCode = sourceCode;
        this.languageId = languageId;
        this.runId = runId;
    }

    public void updateStatus(String status, String details) {
        if (status != null && !status.isBlank()) this.status = status;
        this.statusDetails = details;
    }
}
