package com.loomis.lms.loomislmsbackend.entity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
@Getter
@Setter
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 100)
    private String firstName;

    @Column(nullable = false, length = 100)
    private String lastName;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(nullable = false)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private UserRole role = UserRole.STUDENT;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean blocked;

    private Instant blockedUntil;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean commentsRestricted;

    @Column(nullable = false, columnDefinition = "integer default 0")
    private int sessionVersion;

    public boolean isAccessBlocked() {
        return blocked || (blockedUntil != null && blockedUntil.isAfter(Instant.now()));
    }

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
