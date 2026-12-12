package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "lesson_tasks")
@Getter
public class LessonTask {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "lesson_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Lesson lesson;

    @Column(length = 150)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private LessonTaskType type;

    @Column(columnDefinition = "TEXT")
    private String statement;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "media_file_id")
    private LessonFile mediaFile;

    @Setter
    @Column(nullable = false)
    private Integer position;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @OneToMany(mappedBy = "task", cascade = CascadeType.ALL, orphanRemoval = true)
    private final List<TestQuestion> questions = new ArrayList<>();

    @OneToMany(mappedBy = "task", cascade = CascadeType.REMOVE)
    private final List<TestAttempt> attempts = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "lesson_task_languages", joinColumns = @JoinColumn(name = "task_id"))
    @Column(name = "language_id", nullable = false, length = 30)
    private final Set<String> languageIds = new HashSet<>();

    public void editContent(String title, String statement, LessonFile mediaFile) {
        this.title = title;
        this.statement = statement;
        this.mediaFile = mediaFile;
    }

    protected LessonTask() {
    }

    public LessonTask(
            Lesson lesson, String title, LessonTaskType type, String statement, LessonFile mediaFile
    ) {
        this.lesson = lesson;
        this.title = title;
        this.type = type;
        this.statement = statement;
        this.mediaFile = mediaFile;
        this.createdAt = Instant.now();
    }
}
