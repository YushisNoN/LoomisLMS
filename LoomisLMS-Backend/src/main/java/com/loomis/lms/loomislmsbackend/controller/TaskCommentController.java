package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.services.TaskCommentService;
import com.loomis.lms.loomislmsbackend.services.TaskCommentService.CommentResponse;
import com.loomis.lms.loomislmsbackend.services.TaskCommentService.TaskScope;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({"/api/courses/{courseId}/modules/{moduleId}/lessons/{lessonId}/tasks/{taskId}/comments",
                 "/api/courses/{courseId}/modules/{moduleId}/lessons/{lessonId}/comments"})
public class TaskCommentController {
    private final TaskCommentService comments;

    public TaskCommentController(TaskCommentService comments) {
        this.comments = comments;
    }

    @GetMapping
    public List<CommentResponse> list(@PathVariable UUID courseId, @PathVariable UUID moduleId,
                                      @PathVariable UUID lessonId, @PathVariable(required = false) UUID taskId, Authentication actor) {
        return comments.list(new TaskScope(courseId, moduleId, lessonId, taskId), actor);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public CommentResponse post(@PathVariable UUID courseId, @PathVariable UUID moduleId,
                                @PathVariable UUID lessonId, @PathVariable(required = false) UUID taskId,
                                @RequestParam(required = false) UUID parentId, @RequestParam(defaultValue = "") String markdown,
                                @RequestParam(defaultValue = "false") boolean teacherOnly,
                                @RequestParam(required = false) List<MultipartFile> images, Authentication actor) {
        return comments.post(new TaskScope(courseId, moduleId, lessonId, taskId), actor, parentId, markdown, teacherOnly, images);
    }

    @GetMapping("/images/{imageId}")
    public ResponseEntity<byte[]> image(@PathVariable UUID courseId, @PathVariable UUID moduleId,
                                        @PathVariable UUID lessonId, @PathVariable(required = false) UUID taskId,
                                        @PathVariable UUID imageId, Authentication actor) {
        var image = comments.getImage(new TaskScope(courseId, moduleId, lessonId, taskId), actor, imageId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.getContentType()))
                .cacheControl(CacheControl.noStore())
                .body(image.getContent());
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> error(ResponseStatusException ex) {
        return ResponseEntity.status(ex.getStatusCode()).body(ex.getBody());
    }
}
