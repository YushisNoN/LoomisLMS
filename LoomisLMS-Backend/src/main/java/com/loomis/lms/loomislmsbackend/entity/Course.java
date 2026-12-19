package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "courses")
@Getter
@Setter
public class Course {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 150)
    private String title;

    @Column(length = 1000)
    private String description;

    @Column(length = 100)
    private String subject;

    @Column(nullable = false)
    private boolean published = false;

    @Column(nullable = false, columnDefinition = "boolean not null default false")
    private boolean privateCourse = false;

    @Column(length = 100)
    private String accessCodeHash;

    @Column(unique = true, length = 64)
    private String accessCodeKey;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "teacher_id", nullable = false)
    private User teacher;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @OneToMany(
            mappedBy = "course",
            cascade = CascadeType.ALL,
            orphanRemoval = true
    )
    @OrderBy("position ASC")
    private List<Module> modules = new ArrayList<>();

    public void configureAccess(boolean privateCourse, String accessCodeHash) {
        this.privateCourse = privateCourse;
        this.accessCodeHash = privateCourse ? accessCodeHash : null;
    }

    public boolean acceptsAccessCode(String code, org.springframework.security.crypto.password.PasswordEncoder encoder) {
        return !privateCourse || (code != null && accessCodeHash != null && encoder.matches(code.strip(), accessCodeHash));
    }

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
