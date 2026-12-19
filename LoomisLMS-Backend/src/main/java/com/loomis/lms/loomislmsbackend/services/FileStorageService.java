package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.LessonFile;
import com.loomis.lms.loomislmsbackend.repository.LessonFileRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.sync.RequestBody;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class FileStorageService {
    // Keep the PostgreSQL chunk size stable for existing files.
    private static final int CHUNK_SIZE = 1024 * 1024;
    private static final int DOWNLOAD_BATCH = 4;

    public enum ImportResult { IMPORTED, ALREADY_STORED, SOURCE_MISSING }

    private final LessonFileRepository files;
    private final JdbcTemplate jdbc;
    private final S3FileStorage s3;
    private final List<Path> legacyDirectories;
    private final long maxFileSize;

    public FileStorageService(LessonFileRepository files, JdbcTemplate jdbc, ObjectProvider<S3FileStorage> s3,
                              @Value("${app.file-storage.location}") String legacyLocations,
                              @Value("${app.file-storage.max-file-size}") long maxFileSize) {
        this.files = files;
        this.jdbc = jdbc;
        this.s3 = s3.getIfAvailable();
        this.legacyDirectories = Arrays.stream(legacyLocations.split(",")).map(String::strip).filter(location -> !location.isEmpty())
                .map(Path::of).map(path -> path.toAbsolutePath().normalize()).distinct().toList();
        this.maxFileSize = maxFileSize;
    }

    public boolean usesS3() {
        return s3 != null;
    }

    @Transactional
    public LessonFile storeFile(MultipartFile file, Lesson lesson) {
        if (file == null || file.isEmpty()) throw badRequest("Файл не выбран");
        if (file.getSize() > maxFileSize) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Файл превышает допустимый размер");
        }
        String original = file.getOriginalFilename();
        String name = original == null ? "" : original.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1);
        int extensionStart = name.lastIndexOf('.');
        if (extensionStart <= 0 || name.length() > 255 || name.chars().anyMatch(Character::isISOControl)) {
            throw badRequest("Некорректное имя файла");
        }
        String extension = name.substring(extensionStart + 1).toLowerCase(Locale.ROOT);
        String contentType = switch (extension) {
            case "mp4" -> "video/mp4";
            case "webm" -> "video/webm";
            case "pdf" -> "application/pdf";
            case "pptx" -> "application/vnd.openxmlformats-officedocument.presentationml.presentation";
            case "png" -> "image/png";
            case "jpg", "jpeg" -> "image/jpeg";
            case "webp" -> "image/webp";
            default -> throw badRequest("Неподдерживаемый формат файла");
        };
        if (!contentType.equals(file.getContentType())) throw badRequest("Неподдерживаемый формат файла");

        LessonFile metadata = new LessonFile();
        metadata.setOriginalName(name);
        metadata.setStoredName(UUID.randomUUID() + "." + extension);
        metadata.setContentType(contentType);
        metadata.setSize(file.getSize());
        metadata.setLesson(lesson);
        metadata.setStoredInDatabase(!usesS3());
        files.saveAndFlush(metadata);
        if (usesS3()) {
            var body = RequestBody.fromContentProvider(() -> {
                try {
                    return file.getInputStream();
                } catch (IOException ex) {
                    throw new UncheckedIOException(ex);
                }
            }, file.getSize(), contentType);
            storeInS3(metadata, body);
            return metadata;
        }
        try (InputStream input = file.getInputStream()) {
            storeChunks(metadata, input);
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Не удалось сохранить загруженный файл", ex);
        }
        return metadata;
    }

    @Transactional
    public ImportResult importLegacy(UUID id) {
        LessonFile file = files.lockForImport(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Файл не найден"));
        if (file.getS3ObjectKey() != null) return ImportResult.ALREADY_STORED;
        if (file.isStoredInDatabase()) {
            if (!usesS3()) return ImportResult.ALREADY_STORED;
            copyDatabaseFileToS3(file);
            return ImportResult.IMPORTED;
        }

        Path source = findLegacySource(file.getStoredName());
        if (source == null) return ImportResult.SOURCE_MISSING;
        try {
            if (usesS3()) {
                var body = RequestBody.fromFile(source);
                if (body.optionalContentLength().orElseThrow().longValue() != file.getSize()) {
                    throw new IOException("Legacy file size differs from the recorded size");
                }
                storeInS3(file, body);
            } else {
                try (InputStream input = Files.newInputStream(source)) {
                    storeChunks(file, input);
                    file.setStoredInDatabase(true);
                }
            }
            return ImportResult.IMPORTED;
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Не удалось перенести файл из uploads или его размер изменился", ex);
        }
    }

    private void copyDatabaseFileToS3(LessonFile file) {
        try {
            Path staged = Files.createTempFile("loomis-s3-import-", ".tmp");
            try {
                try (OutputStream output = Files.newOutputStream(staged)) {
                    transferDatabase(file.getId(), 0, file.getSize(), output);
                }
                storeInS3(file, RequestBody.fromFile(staged));
            } finally {
                Files.deleteIfExists(staged);
            }
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Не удалось подготовить файл из PostgreSQL для переноса в S3", ex);
        }
    }

    private void storeInS3(LessonFile file, RequestBody body) {
        String key = "lesson-files/" + file.getId() + "/" + UUID.randomUUID();
        s3.store(key, file.getContentType(), body);
        file.setS3ObjectKey(key);
    }

    void queueDeletion(LessonFile file) {
        if (file.getS3ObjectKey() != null) {
            jdbc.update("insert into pending_s3_deletions (object_key, retry_after) values (?, current_timestamp) on conflict do nothing",
                    file.getS3ObjectKey());
        }
    }

    private Path findLegacySource(String storedName) {
        for (Path directory : legacyDirectories) {
            Path candidate = directory.resolve(storedName).normalize();
            if (directory.equals(candidate.getParent()) && Files.isRegularFile(candidate, LinkOption.NOFOLLOW_LINKS)) return candidate;
        }
        return null;
    }

    private void storeChunks(LessonFile file, InputStream input) throws IOException {
        long remaining = file.getSize();
        int number = 0;
        while (remaining > 0) {
            int expected = (int) Math.min(CHUNK_SIZE, remaining);
            byte[] content = input.readNBytes(expected);
            if (content.length != expected) throw new IOException("File ended before the recorded size");
            jdbc.update("""
                    insert into lesson_file_chunks (id, file_id, chunk_number, content) values (?, ?, ?, ?)
                    """, UUID.randomUUID(), file.getId(), number++, content);
            remaining -= expected;
        }
        if (input.read() != -1) throw new IOException("File exceeds the recorded size");
    }

    public void transfer(UUID fileId, long start, long length, OutputStream output) throws IOException {
        if (length == 0) return;
        LessonFile file = files.findById(fileId).orElseThrow(() -> new IOException("File no longer exists: " + fileId));
        if (file.getS3ObjectKey() != null && usesS3()) {
            s3.transfer(file.getS3ObjectKey(), start, length, output);
            return;
        }
        if (!file.isStoredInDatabase()) throw new IOException("File storage is unavailable: " + fileId);
        transferDatabase(fileId, start, length, output);
    }

    private void transferDatabase(UUID fileId, long start, long length, OutputStream output) throws IOException {
        long offset = start;
        long remaining = length;
        while (remaining > 0) {
            int first = Math.toIntExact(offset / CHUNK_SIZE);
            int last = (int) Math.min(first + DOWNLOAD_BATCH - 1L, (offset + remaining - 1) / CHUNK_SIZE);
            List<Chunk> batch = jdbc.query("""
                    select chunk_number, content from lesson_file_chunks
                    where file_id = ? and chunk_number between ? and ? order by chunk_number
                    """, (row, index) -> new Chunk(row.getInt(1), row.getBytes(2)), fileId, first, last);
            if (batch.size() != last - first + 1) throw new IOException("Missing file chunk for " + fileId);
            for (Chunk chunk : batch) {
                int skip = (int) (offset % CHUNK_SIZE);
                int expected = (int) Math.min(CHUNK_SIZE - skip, remaining);
                if (chunk.number() != offset / CHUNK_SIZE || chunk.content().length < skip + expected) {
                    throw new IOException("Invalid file chunk for " + fileId);
                }
                output.write(chunk.content(), skip, expected);
                offset += expected;
                remaining -= expected;
            }
        }
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private record Chunk(int number, byte[] content) {}
}
