package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.util.UUID;

@Entity
@Table(name = "task_comment_images", indexes = @Index(columnList = "comment_id"))
@Getter
public class TaskCommentImage {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "comment_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private TaskComment comment;

    @Column(nullable = false, length = 30)
    private String contentType;

    @Column(nullable = false, columnDefinition = "bytea")
    private byte[] content;

    protected TaskCommentImage() {}

    public TaskCommentImage(TaskComment comment, String contentType, byte[] content) {
        this.comment = comment;
        this.contentType = contentType;
        this.content = content;
    }
}
