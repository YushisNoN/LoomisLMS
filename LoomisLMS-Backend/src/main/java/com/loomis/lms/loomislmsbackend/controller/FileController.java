package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.repository.LessonFileRepository;
import com.loomis.lms.loomislmsbackend.services.FileStorageService;
import com.loomis.lms.loomislmsbackend.services.LessonService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

@RestController
@RequestMapping("/api/files")
public class FileController {
    private final LessonFileRepository files;
    private final FileStorageService storage;
    private final LessonService lessons;

    public FileController(LessonFileRepository files, FileStorageService storage, LessonService lessons) {
        this.files = files;
        this.storage = storage;
        this.lessons = lessons;
    }

    @RequestMapping(path = "/{fileId}", method = {RequestMethod.GET, RequestMethod.HEAD})
    public ResponseEntity<StreamingResponseBody> getFile(@PathVariable UUID fileId,
            @RequestHeader(value = HttpHeaders.RANGE, required = false) String range,
            HttpServletRequest request, Authentication authentication) {
        var file = files.findById(fileId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Файл не найден"));
        var lesson = file.getLesson();
        var module = lesson.getModule();
        boolean teacher = authentication.getAuthorities().stream().anyMatch(role -> role.getAuthority().equals("ROLE_TEACHER"));
        lessons.getLessonForFileAccess(module.getCourse().getId(), module.getId(), lesson.getId(),
                UUID.fromString(authentication.getName()), teacher);

        if (!file.isStoredInDatabase()) {
            if (file.getS3ObjectKey() != null && !storage.usesS3()) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Хранилище S3 недоступно");
            }
            if (file.getS3ObjectKey() == null && storage.importLegacy(fileId) == FileStorageService.ImportResult.SOURCE_MISSING) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Исходный файл не найден в uploads");
            }
        }

        long size = file.getSize();
        var response = ResponseEntity.ok();
        long start = 0;
        long length = size;
        boolean head = HttpMethod.HEAD.matches(request.getMethod());
        if (!head && range != null && !range.isBlank()) {
            try {
                var ranges = HttpRange.parseRanges(range);
                // A multi-range request can be served as a full response.
                if (ranges.size() == 1) {
                    var requested = ranges.get(0);
                    if (size <= 0) throw new IllegalArgumentException();
                    start = requested.getRangeStart(size);
                    long end = requested.getRangeEnd(size);
                    if (start < 0 || start >= size || end < start) throw new IllegalArgumentException();
                    length = end - start + 1;
                    response = ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                            .header(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + size);
                }
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                        .header(HttpHeaders.CONTENT_RANGE, "bytes */" + size)
                        .header(HttpHeaders.ACCEPT_RANGES, "bytes").build();
            }
        }
        long offset = start;
        long bytes = length;
        StreamingResponseBody body = head ? null : output -> storage.transfer(fileId, offset, bytes, output);
        return response.contentType(MediaType.parseMediaType(file.getContentType()))
                .contentLength(bytes).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename(file.getOriginalName(), StandardCharsets.UTF_8).build().toString())
                .body(body);
    }
}
