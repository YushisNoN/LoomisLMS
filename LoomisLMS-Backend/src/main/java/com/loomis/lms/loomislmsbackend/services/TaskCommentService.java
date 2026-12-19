package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.TaskComment;
import com.loomis.lms.loomislmsbackend.entity.TaskCommentImage;
import com.loomis.lms.loomislmsbackend.repository.TaskCommentImageRepository;
import com.loomis.lms.loomislmsbackend.repository.TaskCommentRepository;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class TaskCommentService {
    public static final int MAX_REPLY_DEPTH = 8;
    private static final int MAX_IMAGES = 3;
    private static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    private static final long MAX_IMAGE_PIXELS = 25_000_000;

    private final LessonService lessons;
    private final LessonTaskService tasks;
    private final UserRepository users;
    private final TaskCommentRepository comments;
    private final TaskCommentImageRepository images;

    public TaskCommentService(LessonService lessons, LessonTaskService tasks,
                              UserRepository users, TaskCommentRepository comments, TaskCommentImageRepository images) {
        this.lessons = lessons;
        this.tasks = tasks;
        this.users = users;
        this.comments = comments;
        this.images = images;
    }

    @Transactional(readOnly = true)
    public List<CommentResponse> list(TaskScope scope, Authentication actor) {
        requireDiscussion(scope, actor);
        UUID userId = UUID.fromString(actor.getName());
        boolean teacher = isTeacher(actor);
        var imageIds = images.findVisibleReferences(scope.targetId(), userId, teacher).stream()
                .collect(Collectors.groupingBy(TaskCommentImageRepository.ImageReference::getCommentId,
                        Collectors.mapping(TaskCommentImageRepository.ImageReference::getId, Collectors.toList())));
        return comments.findVisible(scope.targetId(), userId, teacher).stream()
                .map(comment -> response(comment, imageIds.getOrDefault(comment.getId(), List.of())))
                .toList();
    }

    @Transactional
    public CommentResponse post(TaskScope scope, Authentication actor, UUID parentId, String markdown, boolean teacherOnly,
                                List<MultipartFile> attachments) {
        Discussion target = requireDiscussion(scope, actor);
        var author = users.getReferenceById(UUID.fromString(actor.getName()));
        if (author.isCommentsRestricted()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Для вашего аккаунта ограничена отправка комментариев");
        }
        String body = markdown == null ? "" : markdown.strip();
        List<MultipartFile> files = attachments == null ? List.of() : attachments;
        if (body.length() > 10_000) throw invalid("Комментарий должен содержать не больше 10 000 символов");
        if (files.size() > MAX_IMAGES) throw invalid("Можно прикрепить до трёх фотографий");
        if (body.isEmpty() && files.isEmpty()) throw invalid("Напишите комментарий или прикрепите фото");

        TaskComment parent = parentId == null ? null : comments.findInDiscussion(parentId, scope.targetId())
                .filter(comment -> canRead(comment, actor))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Комментарий для ответа не найден"));
        if (parent != null && parent.getDepth() >= MAX_REPLY_DEPTH) throw invalid("Достигнут предел вложенности ответов");

        UUID recipient = parent == null ? null : parent.getPrivateRecipient();
        if (recipient == null && teacherOnly) {
            recipient = isTeacher(actor) && parent != null ? parent.getAuthor().getId() : author.getId();
        }
        var saved = comments.save(new TaskComment(target.task(), target.lesson(), author, parent, body, recipient));
        List<UUID> imageIds = new ArrayList<>();
        for (MultipartFile file : files) {
            byte[] content = readImage(file);
            imageIds.add(images.save(new TaskCommentImage(saved, imageType(content), content)).getId());
        }
        return response(saved, imageIds);
    }

    @Transactional(readOnly = true)
    public TaskCommentImage getImage(TaskScope scope, Authentication actor, UUID imageId) {
        requireDiscussion(scope, actor);
        return images.findInDiscussion(imageId, scope.targetId())
                .filter(image -> canRead(image.getComment(), actor))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Фото не найдено"));
    }

    private Discussion requireDiscussion(TaskScope scope, Authentication actor) {
        UUID userId = UUID.fromString(actor.getName());
        boolean teacher = isTeacher(actor);
        if (!teacher && actor.getAuthorities().stream().noneMatch(role -> role.getAuthority().equals("ROLE_STUDENT"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Недостаточно прав");
        }
        Lesson lesson = teacher ? lessons.getLesson(scope.courseId(), scope.moduleId(), scope.lessonId(), userId)
                : lessons.getStudentLesson(scope.courseId(), scope.moduleId(), scope.lessonId(), userId);
        return scope.taskId() == null ? new Discussion(lesson, null) : new Discussion(null, tasks.getTask(lesson, scope.taskId()));
    }

    private static boolean canRead(TaskComment comment, Authentication actor) {
        return comment.getPrivateRecipient() == null || isTeacher(actor)
                || comment.getPrivateRecipient().equals(UUID.fromString(actor.getName()));
    }

    private static boolean isTeacher(Authentication actor) {
        return actor.getAuthorities().stream().anyMatch(role -> role.getAuthority().equals("ROLE_TEACHER"));
    }

    private byte[] readImage(MultipartFile file) {
        if (file.isEmpty() || file.getSize() > MAX_IMAGE_BYTES) throw invalid("Размер фото должен быть от 1 байта до 5 МБ");
        try {
            return file.getBytes();
        } catch (IOException ex) {
            throw invalid("Не удалось прочитать фото");
        }
    }

    private String imageType(byte[] content) {
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(content))) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalid("Прикрепите фото в формате JPEG, PNG или GIF");
            var reader = readers.next();
            try {
                String contentType = switch (reader.getFormatName().toLowerCase(Locale.ROOT)) {
                    case "jpeg" -> "image/jpeg";
                    case "png" -> "image/png";
                    case "gif" -> "image/gif";
                    default -> throw invalid("Прикрепите фото в формате JPEG, PNG или GIF");
                };
                reader.setInput(input, true, true);
                if ((long) reader.getWidth(0) * reader.getHeight(0) > MAX_IMAGE_PIXELS) {
                    throw invalid("Разрешение фото слишком большое");
                }
                return contentType;
            } finally {
                reader.dispose();
            }
        } catch (IOException ex) {
            throw invalid("Файл не удалось прочитать как изображение");
        }
    }

    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static CommentResponse response(TaskComment comment, List<UUID> imageIds) {
        var author = comment.getAuthor();
        return new CommentResponse(comment.getId(), comment.getParent() == null ? null : comment.getParent().getId(),
                author.getFirstName() + " " + author.getLastName(), author.getRole().name(), comment.getMarkdown(),
                comment.getCreatedAt(), comment.getDepth(), imageIds, comment.getPrivateRecipient() != null);
    }

    private record Discussion(Lesson lesson, LessonTask task) {}
    public record TaskScope(UUID courseId, UUID moduleId, UUID lessonId, UUID taskId) {
        UUID targetId() { return taskId == null ? lessonId : taskId; }
    }
    public record CommentResponse(UUID id, UUID parentId, String author, String authorRole, String markdown,
                                  Instant createdAt, int depth, List<UUID> imageIds, boolean teacherOnly) {}
}
