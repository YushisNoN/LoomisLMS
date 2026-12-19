package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.repository.LessonFileRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.file-storage.import-on-startup", havingValue = "true")
public class LegacyUploadImport implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(LegacyUploadImport.class);
    private final LessonFileRepository files;
    private final FileStorageService storage;

    public LegacyUploadImport(LessonFileRepository files, FileStorageService storage) {
        this.files = files;
        this.storage = storage;
    }

    @Override
    public void run(ApplicationArguments args) {
        int imported = 0;
        int missing = 0;
        int failed = 0;
        for (var id : files.findLegacyFileIds(storage.usesS3())) {
            try {
                switch (storage.importLegacy(id)) {
                    case IMPORTED -> imported++;
                    case SOURCE_MISSING -> {
                        missing++;
                        log.warn("Uploads import: source not found for file {}", id);
                    }
                    case ALREADY_STORED -> { }
                }
            } catch (RuntimeException ex) {
                failed++;
                log.warn("Uploads import failed for file {}", id, ex);
            }
        }
        log.info("Uploads import: {} imported, {} sources not found, {} failed", imported, missing, failed);
    }
}
