package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.dto.test.StudentTestQuestionResponse;
import com.loomis.lms.loomislmsbackend.dto.test.StudentTestResult;
import com.loomis.lms.loomislmsbackend.dto.test.StudentTestSubmissionRequest;
import com.loomis.lms.loomislmsbackend.services.StudentTestService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping(
        "/api/courses/{courseId}/modules/{moduleId}/lessons/{lessonId}/tasks/{taskId}/questions/student"
)
public class StudentTestController {

    private final StudentTestService studentTestService;

    public StudentTestController(StudentTestService studentTestService) {
        this.studentTestService = studentTestService;
    }

    @GetMapping
    public List<StudentTestQuestionResponse> getQuestions(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId,
            Authentication authentication
    ) {
        if (isTeacher(authentication)) {
            UUID teacherId = UUID.fromString(authentication.getName());
            return studentTestService.previewQuestions(courseId, moduleId, lessonId, taskId, teacherId);
        }

        return studentTestService.getQuestions(
                courseId, moduleId, lessonId, taskId, requireStudent(authentication)
        );
    }

    @PostMapping("/preview")
    public StudentTestResult submitPreview(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId,
            @Valid @RequestBody StudentTestSubmissionRequest request, Authentication authentication
    ) {
        if (!isTeacher(authentication)) {
            throw new AccessDeniedException("Недостаточно прав");
        }

        UUID teacherId = UUID.fromString(authentication.getName());
        return studentTestService.submitPreview(courseId, moduleId, lessonId, taskId, teacherId, request);
    }

    @PostMapping("/attempts")
    @ResponseStatus(HttpStatus.CREATED)
    public StudentTestResult submit(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId,
            @Valid @RequestBody StudentTestSubmissionRequest request, Authentication authentication
    ) {
        return studentTestService.submit(
                courseId, moduleId, lessonId, taskId, requireStudent(authentication), request
        );
    }

    @GetMapping("/attempts/latest")
    public ResponseEntity<StudentTestResult> getLatestAttempt(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId,
            Authentication authentication
    ) {
        return studentTestService.getLatestAttempt(
                courseId, moduleId, lessonId, taskId, requireStudent(authentication)
        ).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Void> handleInvalidBody() {
        return ResponseEntity.badRequest().build();
    }

    private UUID requireStudent(Authentication authentication) {
        boolean isStudent = authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_STUDENT"));
        if (!isStudent) {
            throw new AccessDeniedException("Недостаточно прав");
        }
        return UUID.fromString(authentication.getName());
    }

    private boolean isTeacher(Authentication authentication) {
        return authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_TEACHER"));
    }
}
