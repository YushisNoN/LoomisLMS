package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.LessonTaskType;
import com.loomis.lms.loomislmsbackend.dto.CodingTestCase;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loomis.lms.loomislmsbackend.services.LessonService;
import com.loomis.lms.loomislmsbackend.services.CourseProgressService;
import com.loomis.lms.loomislmsbackend.services.CodingSubmissionService;
import com.loomis.lms.loomislmsbackend.services.CourseProgressService.TaskOutcome;
import com.loomis.lms.loomislmsbackend.services.LessonTaskService;
import com.loomis.lms.loomislmsbackend.services.ProgrammingLanguageCatalog;
import com.loomis.lms.loomislmsbackend.services.ProgrammingLanguageCatalog.Language;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/courses/{courseId}/modules/{moduleId}/lessons/{lessonId}/tasks")
public class LessonTaskController {

    private final LessonService lessonService;
    private final LessonTaskService taskService;
    private final ProgrammingLanguageCatalog languages;
    private final ObjectMapper objectMapper;
    private final CourseProgressService progressService;
    private final CodingSubmissionService codingSubmissionService;

    public LessonTaskController(
            LessonService lessonService, LessonTaskService taskService, ProgrammingLanguageCatalog languages,
            ObjectMapper objectMapper, CourseProgressService progressService, CodingSubmissionService codingSubmissionService
    ) {
        this.lessonService = lessonService;
        this.taskService = taskService;
        this.languages = languages;
        this.objectMapper = objectMapper;
        this.progressService = progressService;
        this.codingSubmissionService = codingSubmissionService;
    }

    @GetMapping
    public List<TaskResponse> getTasks(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            Authentication authentication
    ) {
        Lesson lesson = ownedLesson(courseId, moduleId, lessonId, authentication);
        return taskService.getTasks(lesson).stream().map(this::toResponse).toList();
    }

    @GetMapping("/languages")
    public List<Language> getLanguages(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            Authentication authentication
    ) {
        ownedLesson(courseId, moduleId, lessonId, authentication);
        return languages.available();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TaskResponse createTask(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @Valid @RequestBody TaskRequest request, Authentication authentication
    ) {
        Lesson lesson = ownedLesson(courseId, moduleId, lessonId, authentication);
        return toResponse(
                taskService.createTask(
                        lesson, request.title(), request.type(), request.statement(),
                        request.fileId(), request.languageIds()
                )
        );
    }

    @PutMapping("/order")
    public List<TaskResponse> reorderTasks(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @Valid @RequestBody TaskOrderRequest request, Authentication authentication
    ) {
        Lesson lesson = ownedLesson(courseId, moduleId, lessonId, authentication);
        return taskService.reorderTasks(lesson, request.taskIds()).stream().map(this::toResponse).toList();
    }

    @PutMapping("/{taskId}")
    public TaskResponse updateContent(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId, @Valid @RequestBody TaskContentRequest request,
            Authentication authentication
    ) {
        Lesson lesson = ownedLesson(courseId, moduleId, lessonId, authentication);
        return toResponse(taskService.updateContent(
                lesson, taskId, request.title(), request.statement(), request.fileId(), request.languageIds()
        ));
    }

    @PutMapping("/{taskId}/coding-settings")
    public TaskResponse updateCodingSettings(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId, @Valid @RequestBody CodingSettingsRequest request,
            Authentication authentication
    ) {
        Lesson lesson = ownedLesson(courseId, moduleId, lessonId, authentication);
        return toResponse(taskService.updateCodingSettings(lesson, taskId, request.points(),
                request.timeLimitMs(), request.memoryLimitMb(), request.maxAttempts(),
                request.tests(), request.checkerMode(), request.customCheckerSource(), request.customValidatorSource()));
    }

    @GetMapping("/{taskId}/coding-settings")
    public CodingSettingsRequest getCodingSettings(@PathVariable UUID courseId, @PathVariable UUID moduleId,
            @PathVariable UUID lessonId, @PathVariable UUID taskId, Authentication authentication) {
        Lesson lesson = ownedLesson(courseId, moduleId, lessonId, authentication);
        LessonTask task = taskService.getTask(lesson, taskId);
        try {
            return new CodingSettingsRequest(task.getPoints(), task.getTimeLimitMs(), task.getMemoryLimitMb(),
                    task.getMaxAttempts(), objectMapper.readValue(task.getCodingTestsJson(), new TypeReference<>() {}),
                    task.getCheckerMode(), task.getCustomCheckerSource(), task.getCustomValidatorSource());
        } catch (Exception e) {
            return new CodingSettingsRequest(task.getPoints(), task.getTimeLimitMs(), task.getMemoryLimitMb(),
                    task.getMaxAttempts(), List.of(), task.getCheckerMode(), task.getCustomCheckerSource(), task.getCustomValidatorSource());
        }
    }

    public record TaskOrderRequest(@NotNull List<@NotNull UUID> taskIds) {}
    public record TaskContentRequest(@Size(max = 150) String title, String statement, UUID fileId,
                                     List<String> languageIds) {}
    public record CodingSettingsRequest(@NotNull Integer points, @NotNull Integer timeLimitMs,
                                        @NotNull Integer memoryLimitMb, @NotNull Integer maxAttempts,
                                        @NotNull List<CodingTestCase> tests, @NotNull String checkerMode,
                                        String customCheckerSource, String customValidatorSource) {}

    @GetMapping("/student")
    public List<TaskResponse> getStudentTasks(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            Authentication authentication
    ) {
        if (authentication.getAuthorities().stream()
                .noneMatch(authority -> authority.getAuthority().equals("ROLE_STUDENT"))) {
            throw new AccessDeniedException("Недостаточно прав");
        }
        UUID studentId = UUID.fromString(authentication.getName());
        Lesson lesson = lessonService.getStudentLesson(courseId, moduleId, lessonId, studentId);
        codingSubmissionService.syncLessonVerdicts(lesson.getId(), studentId);
        var outcomes = progressService.taskOutcomes(lesson.getId(), studentId);
        return taskService.getTasks(lesson).stream().map(task -> toResponse(task, outcomes.get(task.getId()))).toList();
    }

    private Lesson ownedLesson(UUID courseId, UUID moduleId, UUID lessonId, Authentication authentication) {
        if (authentication.getAuthorities().stream()
                .noneMatch(authority -> authority.getAuthority().equals("ROLE_TEACHER"))) {
            throw new AccessDeniedException("Недостаточно прав");
        }
        UUID teacherId = UUID.fromString(authentication.getName());
        return lessonService.getLesson(courseId, moduleId, lessonId, teacherId);
    }

    public record TaskRequest(@Size(max = 150) String title, @NotNull LessonTaskType type,
                              String statement, UUID fileId, List<String> languageIds) {
    }

    private TaskResponse toResponse(LessonTask task) {
        return toResponse(task, null);
    }

    private TaskResponse toResponse(LessonTask task, TaskOutcome outcome) {
        String mediaUrl = task.getMediaFile() == null ? null : "/api/files/" + task.getMediaFile().getId();
        String mediaContentType = task.getMediaFile() == null ? null : task.getMediaFile().getContentType();
        List<Language> allowed = task.getType() == LessonTaskType.CODING_TASK
                ? languages.forTask(task.getLanguageIds())
                : List.of();
        return new TaskResponse(
                task.getId(), task.getTitle(), task.getType(), task.getStatement(), mediaUrl, mediaContentType,
                allowed, task.getPoints(), task.getTimeLimitMs(), task.getMemoryLimitMb(), task.getMaxAttempts(),
                task.getEjudgeContestId(), task.getEjudgeProblemName(), outcome
        );
    }

    public record TaskResponse(UUID id, String title, LessonTaskType type,
                               String statement, String mediaUrl, String mediaContentType, List<Language> languages,
                               Integer points, Integer timeLimitMs, Integer memoryLimitMb, Integer maxAttempts,
                               Integer ejudgeContestId, String ejudgeProblemName, TaskOutcome outcome) {
    }
}
