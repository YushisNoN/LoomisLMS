package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.LessonTaskType;
import com.loomis.lms.loomislmsbackend.entity.WrittenAttempt;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;
import com.loomis.lms.loomislmsbackend.repository.WrittenAttemptRepository;
import com.loomis.lms.loomislmsbackend.services.LessonService;
import com.loomis.lms.loomislmsbackend.services.LessonTaskService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/courses/{courseId}/modules/{moduleId}/lessons/{lessonId}/tasks/{taskId}/written")
public class WrittenAttemptController {
    private final LessonService lessons;
    private final LessonTaskService tasks;
    private final UserRepository users;
    private final WrittenAttemptRepository attempts;

    public WrittenAttemptController(LessonService lessons, LessonTaskService tasks, UserRepository users,
                                    WrittenAttemptRepository attempts) {
        this.lessons = lessons;
        this.tasks = tasks;
        this.users = users;
        this.attempts = attempts;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<Response> list(@PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
                               @PathVariable UUID taskId, Authentication auth) {
        boolean teacher = hasRole(auth, "ROLE_TEACHER");
        LessonTask task = writtenTask(courseId, moduleId, lessonId, taskId, auth, teacher);
        var rows = teacher ? attempts.findAllByTask_IdOrderBySubmittedAtDesc(task.getId())
                : attempts.findAllByTask_IdAndStudent_IdOrderBySubmittedAtDesc(task.getId(), UUID.fromString(auth.getName()));
        return rows.stream().map(Response::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Response submit(@PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
                           @PathVariable UUID taskId, @Valid @RequestBody Submission request, Authentication auth) {
        LessonTask task = writtenTask(courseId, moduleId, lessonId, taskId, auth, false);
        var student = users.getReferenceById(UUID.fromString(auth.getName()));
        return Response.from(attempts.save(new WrittenAttempt(task, student, request.answer().strip())));
    }

    @PutMapping("/{attemptId}")
    @Transactional
    public Response grade(@PathVariable UUID courseId, @PathVariable UUID moduleId, @PathVariable UUID lessonId,
                          @PathVariable UUID taskId, @PathVariable UUID attemptId, @Valid @RequestBody Grade request,
                          Authentication auth) {
        LessonTask task = writtenTask(courseId, moduleId, lessonId, taskId, auth, true);
        var attempt = attempts.findByIdAndTask_Id(attemptId, task.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ответ не найден"));
        attempt.grade(request.accepted(), request.feedback() == null ? null : request.feedback().strip());
        return Response.from(attempt);
    }

    private LessonTask writtenTask(UUID course, UUID module, UUID lessonId, UUID taskId, Authentication auth, boolean teacher) {
        if (!hasRole(auth, teacher ? "ROLE_TEACHER" : "ROLE_STUDENT")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Недостаточно прав");
        }
        UUID userId = UUID.fromString(auth.getName());
        var lesson = teacher ? lessons.getLesson(course, module, lessonId, userId)
                : lessons.getStudentLesson(course, module, lessonId, userId);
        LessonTask task = tasks.getTask(lesson, taskId);
        if (task.getType() != LessonTaskType.WRITTEN) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Задание не найдено");
        return task;
    }

    private static boolean hasRole(Authentication auth, String role) {
        return auth.getAuthorities().stream().anyMatch(item -> item.getAuthority().equals(role));
    }

    public record Submission(@NotBlank @Size(max = 10_000) String answer) {}
    public record Grade(@NotNull Boolean accepted, @Size(max = 2000) String feedback) {}
    public record Response(UUID id, String student, String answer, Boolean accepted, String feedback, Instant submittedAt) {
        static Response from(WrittenAttempt attempt) {
            var student = attempt.getStudent();
            return new Response(attempt.getId(), student.getFirstName() + " " + student.getLastName(), attempt.getAnswer(),
                    attempt.getAccepted(), attempt.getFeedback(), attempt.getSubmittedAt());
        }
    }
}
