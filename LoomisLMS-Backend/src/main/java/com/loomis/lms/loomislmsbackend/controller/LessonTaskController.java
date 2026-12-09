package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.LessonTaskType;
import com.loomis.lms.loomislmsbackend.services.LessonService;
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

    public LessonTaskController(
            LessonService lessonService, LessonTaskService taskService, ProgrammingLanguageCatalog languages
    ) {
        this.lessonService = lessonService;
        this.taskService = taskService;
        this.languages = languages;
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

    @GetMapping("/{taskId}")
    public TaskResponse getTask(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId, Authentication authentication
    ) {
        Lesson lesson = ownedLesson(courseId, moduleId, lessonId, authentication);
        return toResponse(taskService.getTask(lesson, taskId));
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
                        request.videoFileId(), request.languageIds()
                )
        );
    }

    @PutMapping("/{taskId}/languages")
    public TaskResponse updateLanguages(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            @PathVariable UUID taskId, @Valid @RequestBody LanguageRequest request,
            Authentication authentication
    ) {
        Lesson lesson = ownedLesson(courseId, moduleId, lessonId, authentication);
        return toResponse(taskService.updateLanguages(lesson, taskId, request.languageIds()));
    }

    @GetMapping("/student")
    public List<TaskResponse> getStudentTasks(
            @PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
            Authentication authentication
    ) {
        if (authentication.getAuthorities().stream()
                .noneMatch(authority -> authority.getAuthority().equals("ROLE_STUDENT"))) {
            throw new AccessDeniedException("Недостаточно прав");
        }
        Lesson lesson = lessonService.getPublishedLesson(courseId, moduleId, lessonId);
        return taskService.getTasks(lesson).stream().map(this::toResponse).toList();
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
                              String statement, UUID videoFileId, List<String> languageIds) {
    }

    public record LanguageRequest(@NotNull List<String> languageIds) {
    }

    private TaskResponse toResponse(LessonTask task) {
        String videoUrl = task.getVideoFile() == null ? null : "/api/files/" + task.getVideoFile().getId();
        List<Language> allowed = task.getType() == LessonTaskType.CODING_TASK
                ? languages.forTask(task.getLanguageIds())
                : List.of();
        return new TaskResponse(
                task.getId(), task.getTitle(), task.getType(), task.getStatement(), videoUrl, allowed
        );
    }

    public record TaskResponse(UUID id, String title, LessonTaskType type,
                               String statement, String videoUrl, List<Language> languages) {
    }
}
