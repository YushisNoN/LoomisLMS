package com.loomis.lms.loomislmsbackend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "pending_s3_deletions")
public class PendingS3Deletion {
    @Id
    @Column(name = "object_key")
    private String objectKey;

    @Column(nullable = false)
    private Instant retryAfter;

    protected PendingS3Deletion() {}
}
