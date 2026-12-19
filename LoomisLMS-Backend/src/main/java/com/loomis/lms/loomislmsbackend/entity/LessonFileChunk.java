package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.util.UUID;

@Entity
@Table(name = "lesson_file_chunks", uniqueConstraints = @UniqueConstraint(columnNames = {"file_id", "chunk_number"}))
public class LessonFileChunk {
    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "file_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private LessonFile file;

    @Column(name = "chunk_number", nullable = false)
    private int chunkNumber;

    @Column(name = "content", nullable = false, columnDefinition = "bytea")
    private byte[] content;

    protected LessonFileChunk() {}

}
