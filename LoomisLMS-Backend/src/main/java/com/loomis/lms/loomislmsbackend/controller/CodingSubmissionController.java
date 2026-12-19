package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.services.CodingSubmissionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.Authentication;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/courses/{courseId}/modules/{moduleId}/lessons/{lessonId}/tasks/{taskId}/submissions")
public class CodingSubmissionController {
    private final CodingSubmissionService submissions;

    public CodingSubmissionController(CodingSubmissionService submissions) { this.submissions = submissions; }

    @PostMapping
    public CodingSubmissionService.SubmissionResponse submit(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId, @Valid @RequestBody SourceRequest request, Authentication authentication) {
        requireRole(authentication, "ROLE_STUDENT");
        return submissions.submit(courseId, moduleId, lessonId, taskId, UUID.fromString(authentication.getName()),
                request.sourceCode(), request.languageId());
    }

    @GetMapping
    public List<CodingSubmissionService.SubmissionResponse> list(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId, Authentication authentication) {
        requireRole(authentication, "ROLE_STUDENT");
        return submissions.list(courseId, moduleId, lessonId, taskId, UUID.fromString(authentication.getName()));
    }

    @PostMapping("/preview")
    public CodingSubmissionService.PreviewResponse preview(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId, @Valid @RequestBody PreviewRequest request, Authentication authentication) {
        boolean teacher = hasRole(authentication, "ROLE_TEACHER");
        if (!teacher && !hasRole(authentication, "ROLE_STUDENT"))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Проверка кода доступна студентам и преподавателю курса");
        return submissions.preview(courseId, moduleId, lessonId, taskId, UUID.fromString(authentication.getName()),
                teacher, request.sourceCode(), request.languageId(), request.input());
    }

    @GetMapping("/preview-status/{submitId}")
    public Object previewStatus(@PathVariable UUID courseId, @PathVariable UUID moduleId,
            @PathVariable UUID lessonId, @PathVariable UUID taskId, @PathVariable int submitId,
            Authentication authentication) {
        boolean teacher = hasRole(authentication, "ROLE_TEACHER");
        if (!teacher && !hasRole(authentication, "ROLE_STUDENT"))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Проверка кода доступна студентам и преподавателю курса");
        return submissions.previewStatus(courseId, moduleId, lessonId, taskId,
                UUID.fromString(authentication.getName()), teacher, submitId);
    }

    private void requireRole(Authentication authentication, String role) {
        if (!hasRole(authentication, role))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Отправлять решения может только аккаунт студента");
    }

    private boolean hasRole(Authentication authentication, String role) {
        return authentication.getAuthorities().stream().anyMatch(a -> role.equals(a.getAuthority()));
    }

    public record SourceRequest(@NotBlank @Size(max = 65536) String sourceCode, @NotBlank String languageId) {}
    public record PreviewRequest(@Size(max = 65536) String sourceCode, @NotBlank String languageId,
                                 @Size(max = 16384) String input) {}
}
