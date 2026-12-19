package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.LessonFile;
import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.LessonTaskType;
import com.loomis.lms.loomislmsbackend.dto.CodingTestCase;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loomis.lms.loomislmsbackend.repository.LessonFileRepository;
import com.loomis.lms.loomislmsbackend.repository.LessonTaskRepository;
import com.loomis.lms.loomislmsbackend.repository.LessonRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.UUID;

@Service
public class LessonTaskService {

    private final LessonTaskRepository taskRepository;
    private final LessonRepository lessonRepository;
    private final LessonFileRepository fileRepository;
    private final ProgrammingLanguageCatalog languages;
    private final ObjectMapper objectMapper;
    private final EjudgeProvisioningService provisioning;

    public LessonTaskService(
            LessonTaskRepository taskRepository, LessonFileRepository fileRepository,
            ProgrammingLanguageCatalog languages, LessonRepository lessonRepository,
            ObjectMapper objectMapper, EjudgeProvisioningService provisioning
    ) {
        this.taskRepository = taskRepository;
        this.fileRepository = fileRepository;
        this.languages = languages;
        this.lessonRepository = lessonRepository;
        this.objectMapper = objectMapper;
        this.provisioning = provisioning;
    }

    public List<LessonTask> getTasks(Lesson lesson) {
        return taskRepository.findAllByLesson_IdOrderByPositionAscIdAsc(lesson.getId());
    }

    public LessonTask getTask(Lesson lesson, UUID taskId) {
        return taskRepository.findByIdAndLesson_Id(taskId, lesson.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Задание не найдено"
                ));
    }

    @Transactional
    public LessonTask createTask(
            Lesson lesson, String title, LessonTaskType type, String statement, UUID fileId,
            List<String> languageIds
    ) {
        lockLesson(lesson);
        List<LessonTask> tasks = getTasks(lesson);
        LessonTask task = new LessonTask(lesson, null, type, null, null);
        applyContent(task, title, statement, fileId, false);
        task.setPosition(tasks.isEmpty() ? 0 : tasks.get(tasks.size() - 1).getPosition() + 1);
        if (type == LessonTaskType.CODING_TASK && languageIds != null) {
            applyLanguages(task, languageIds);
        }
        return taskRepository.save(task);
    }

    @Transactional
    public List<LessonTask> reorderTasks(Lesson lesson, List<UUID> taskIds) {
        lockLesson(lesson);
        Map<UUID, LessonTask> tasks = getTasks(lesson).stream()
                .collect(Collectors.toMap(LessonTask::getId, Function.identity()));
        if (taskIds.size() != tasks.size() || !tasks.keySet().equals(new HashSet<>(taskIds))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите все задания урока по одному разу");
        }

        List<LessonTask> ordered = taskIds.stream().map(tasks::get).toList();
        for (int i = 0; i < ordered.size(); i++) {
            ordered.get(i).setPosition(i);
        }
        return ordered;
    }

    @Transactional
    public LessonTask updateContent(
            Lesson lesson, UUID taskId, String title, String statement, UUID fileId, List<String> languageIds
    ) {
        lockLesson(lesson);
        LessonTask task = getTask(lesson, taskId);
        applyContent(task, title, statement, fileId, true);
        if (languageIds != null) {
            applyLanguages(task, languageIds);
        }
        return task;
    }

    private void lockLesson(Lesson lesson) {
        lessonRepository.findForUpdateById(lesson.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Урок не найден"));
    }

    private void applyContent(LessonTask task, String title, String statement, UUID fileId, boolean keepMedia) {
        LessonTaskType type = task.getType();
        String normalizedTitle = title == null || title.isBlank() ? null : title.strip();
        String content = null;
        LessonFile media = null;
        if (type == LessonTaskType.THEORY || type == LessonTaskType.CODING_TASK || type == LessonTaskType.WRITTEN) {
            if (statement == null || statement.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Заполните текст задания");
            }
            content = statement.strip();
        } else if (type == LessonTaskType.VIDEO || type == LessonTaskType.PRESENTATION) {
            if (fileId == null && type == LessonTaskType.VIDEO && statement != null && !statement.isBlank()) {
                content = youtubeLink(statement.strip());
            } else if (fileId == null && keepMedia) {
                media = task.getMediaFile();
                content = task.getStatement();
            } else {
                media = requireMedia(task.getLesson(), type, fileId);
            }
        }
        task.editContent(normalizedTitle, content, media);
    }

    private void applyLanguages(LessonTask task, List<String> languageIds) {
        if (task.getType() != LessonTaskType.CODING_TASK) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Это задание не принимает код");
        }
        var selection = languages.validateSelection(languageIds);
        task.getLanguageIds().clear();
        task.getLanguageIds().addAll(selection);
    }

    private String youtubeLink(String value) {
        try {
            URI uri = URI.create(value);
            String host = uri.getHost();
            if ("https".equalsIgnoreCase(uri.getScheme()) && host != null
                    && List.of("youtu.be", "youtube.com", "www.youtube.com", "m.youtube.com")
                        .contains(host.toLowerCase(java.util.Locale.ROOT))) {
                return value;
            }
        } catch (IllegalArgumentException ignored) {
            // Invalid links are reported through the same response below.
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите ссылку HTTPS на YouTube");
    }

    private LessonFile requireMedia(Lesson lesson, LessonTaskType type, UUID fileId) {
        if (fileId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Загрузите файл задания");
        }
        List<String> formats = type == LessonTaskType.VIDEO
                ? List.of("video/mp4", "video/webm")
                : List.of("application/pdf", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
        return fileRepository.findByIdAndLesson_Id(fileId, lesson.getId())
                .filter(file -> formats.contains(file.getContentType()))
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Выберите файл подходящего формата из этого урока"
                ));
    }

    public LessonTask requireTest(Lesson lesson, UUID taskId) {
        LessonTask task = getTask(lesson, taskId);
        if (task.getType() != LessonTaskType.TEST) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Задание не является тестом");
        }
        return task;
    }

    @Transactional
    public LessonTask updateCodingSettings(Lesson lesson, UUID taskId, Integer points, Integer timeLimitMs,
                                           Integer memoryLimitMb, Integer maxAttempts,
                                           List<CodingTestCase> tests, String checkerMode, String customCheckerSource,
                                           String customValidatorSource) {
        LessonTask task = getTask(lesson, taskId);
        if (task.getType() != LessonTaskType.CODING_TASK) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Это не задача с кодом");
        }
        if (task.getTitle() == null || task.getTitle().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите название задачи");
        }
        if (points == null || points < 0 || points > 10000
                || timeLimitMs == null || timeLimitMs < 100 || timeLimitMs > 60000
                || memoryLimitMb == null || memoryLimitMb < 16 || memoryLimitMb > 4096
                || maxAttempts == null || maxAttempts < 0 || maxAttempts > 1000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Проверьте баллы, лимиты и число попыток");
        }
        if (tests == null || tests.isEmpty() || tests.size() > 200 || tests.stream().anyMatch(t -> t.input() == null
                || t.output() == null || t.input().length() > 1_000_000 || t.output().length() > 1_000_000)
                || tests.stream().mapToLong(t -> (long) t.input().length() + t.output().length()).sum() > 2_000_000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Добавьте от 1 до 200 тестов с входными данными и ответом");
        if (!List.of("EXACT", "WHITESPACE", "INTEGER", "CUSTOM").contains(checkerMode))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Неизвестный режим проверки");
        if ("CUSTOM".equals(checkerMode) && (customCheckerSource == null || customCheckerSource.isBlank()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Добавьте исходный код чекера");
        if (customCheckerSource != null && customCheckerSource.length() > 100_000
                || customValidatorSource != null && customValidatorSource.length() > 100_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Исходный код чекера или валидатора слишком большой");
        }
        try {
            String json = objectMapper.writeValueAsString(tests);
            String problemName = "L" + task.getId().toString().replace("-", "").substring(0, 8);
            task.configureCoding(points, timeLimitMs, memoryLimitMb, maxAttempts, provisioning.getContestId(), problemName,
                    json, checkerMode, customCheckerSource, customValidatorSource);
            provisioning.enqueue(task);
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, exception.getMessage());
        }
        return task;
    }
}
