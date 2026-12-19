package com.loomis.lms.loomislmsbackend.services;

import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;

import java.io.IOException;
import java.io.OutputStream;
import java.net.URI;
import java.time.Duration;

@Component
@EnableScheduling
@ConditionalOnProperty(name = "app.file-storage.s3.enabled", havingValue = "true")
public class S3FileStorage {
    private static final Logger log = LoggerFactory.getLogger(S3FileStorage.class);
    private final S3Client client;
    private final String bucket;
    private final JdbcTemplate jdbc;

    public S3FileStorage(JdbcTemplate jdbc,
                         @Value("${app.file-storage.s3.endpoint}") String endpoint,
                         @Value("${app.file-storage.s3.region}") String region,
                         @Value("${app.file-storage.s3.bucket}") String bucket,
                         @Value("${app.file-storage.s3.access-key-id}") String accessKey,
                         @Value("${app.file-storage.s3.secret-access-key}") String secretKey,
                         @Value("${app.file-storage.s3.path-style}") boolean pathStyle) {
        this.jdbc = jdbc;
        this.bucket = bucket;
        var builder = S3Client.builder()
                .region(Region.of(region))
                .forcePathStyle(pathStyle)
                .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                .overrideConfiguration(config -> config.apiCallTimeout(Duration.ofMinutes(10)));
        if (!endpoint.isBlank()) builder.endpointOverride(URI.create(endpoint));
        if (accessKey.isBlank() != secretKey.isBlank()) {
            throw new IllegalArgumentException("Both S3 access credentials must be configured together");
        }
        if (!accessKey.isBlank()) {
            builder.credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey)));
        }
        client = builder.build();
    }

    void store(String key, String contentType, RequestBody body) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_ROLLED_BACK) return;
                try {
                    client.deleteObject(request -> request.bucket(bucket).key(key));
                } catch (SdkException ex) {
                    log.warn("Could not remove rolled-back S3 object {}", key, ex);
                }
            }
        });
        try {
            client.putObject(request -> request.bucket(bucket).key(key).contentType(contentType), body);
        } catch (SdkException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Не удалось сохранить файл в S3", ex);
        }
    }

    void transfer(String key, long start, long length, OutputStream output) throws IOException {
        String range = "bytes=" + start + "-" + (start + length - 1);
        try (var stream = client.getObject(request -> request.bucket(bucket).key(key).range(range))) {
            if (stream.response().contentLength() != length) {
                stream.abort();
                throw new IOException("S3 returned an incorrect length for " + key);
            }
            try {
                if (stream.transferTo(output) != length) throw new IOException("Incomplete S3 object " + key);
            } catch (IOException ex) {
                stream.abort();
                throw ex;
            }
        } catch (SdkException ex) {
            throw new IOException("Could not read S3 object " + key, ex);
        }
    }

    @Scheduled(fixedDelay = 60_000)
    @Transactional
    public void removePendingObjects() {
        var keys = jdbc.queryForList("""
                select object_key from pending_s3_deletions
                where retry_after <= current_timestamp
                order by retry_after, object_key limit 10 for update skip locked
                """, String.class);
        for (String key : keys) {
            try {
                client.deleteObject(request -> request.bucket(bucket).key(key)
                        .overrideConfiguration(config -> config.apiCallTimeout(Duration.ofSeconds(10))));
                jdbc.update("delete from pending_s3_deletions where object_key = ?", key);
            } catch (SdkException ex) {
                jdbc.update("update pending_s3_deletions set retry_after = current_timestamp + interval '5 minutes' where object_key = ?", key);
                log.warn("Could not delete S3 object {}; scheduled a retry", key, ex);
            }
        }
    }

    @PreDestroy
    void close() {
        client.close();
    }
}
