package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "task_comments", indexes = @Index(columnList = "task_id, created_at"))
@Getter
public class TaskComment {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "task_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private LessonTask task;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "lesson_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Lesson lesson;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "author_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User author;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private TaskComment parent;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String markdown;

    @Column(nullable = false)
    private int depth;

    private UUID privateRecipient;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected TaskComment() {}

    public TaskComment(LessonTask task, Lesson lesson, User author, TaskComment parent, String markdown, UUID privateRecipient) {
        this.task = task;
        this.lesson = lesson;
        this.author = author;
        this.parent = parent;
        this.markdown = markdown;
        this.depth = parent == null ? 0 : parent.getDepth() + 1;
        this.privateRecipient = privateRecipient;
    }
}
