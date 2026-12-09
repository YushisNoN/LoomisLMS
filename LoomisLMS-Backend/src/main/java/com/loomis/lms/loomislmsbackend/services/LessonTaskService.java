package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.LessonFile;
import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.LessonTaskType;
import com.loomis.lms.loomislmsbackend.repository.LessonFileRepository;
import com.loomis.lms.loomislmsbackend.repository.LessonTaskRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Service
public class LessonTaskService {

    private final LessonTaskRepository taskRepository;
    private final LessonFileRepository fileRepository;
    private final ProgrammingLanguageCatalog languages;

    public LessonTaskService(
            LessonTaskRepository taskRepository, LessonFileRepository fileRepository,
            ProgrammingLanguageCatalog languages
    ) {
        this.taskRepository = taskRepository;
        this.fileRepository = fileRepository;
        this.languages = languages;
    }

    public List<LessonTask> getTasks(Lesson lesson) {
        return taskRepository.findAllByLesson_IdOrderByCreatedAtAscIdAsc(lesson.getId());
    }

    public LessonTask getTask(Lesson lesson, UUID taskId) {
        return taskRepository.findByIdAndLesson_Id(taskId, lesson.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Задание не найдено"
                ));
    }

    public LessonTask createTask(
            Lesson lesson, String title, LessonTaskType type, String statement, UUID videoFileId,
            List<String> languageIds
    ) {
        if (type == LessonTaskType.CODING_TASK && (statement == null || statement.isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите условие задачи");
        }

        String taskTitle = title == null || title.isBlank() ? null : title.strip();
        LessonFile video = type == LessonTaskType.VIDEO ? requireVideo(lesson, videoFileId) : null;
        LessonTask task = new LessonTask(lesson, taskTitle, type,
                type == LessonTaskType.CODING_TASK ? statement.strip() : null, video);
        if (type == LessonTaskType.CODING_TASK && languageIds != null) {
            task.getLanguageIds().addAll(languages.validateSelection(languageIds));
        }
        return taskRepository.save(task);
    }

    @Transactional
    public LessonTask updateLanguages(Lesson lesson, UUID taskId, List<String> languageIds) {
        LessonTask task = taskRepository.findForUpdateByIdAndLesson_Id(taskId, lesson.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Задание не найдено"));
        if (task.getType() != LessonTaskType.CODING_TASK) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Это задание не принимает код");
        }
        var selection = languages.validateSelection(languageIds);
        task.getLanguageIds().clear();
        task.getLanguageIds().addAll(selection);
        return task;
    }

    private LessonFile requireVideo(Lesson lesson, UUID fileId) {
        if (fileId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Загрузите видео");
        }
        return fileRepository.findByIdAndLesson_Id(fileId, lesson.getId())
                .filter(file -> List.of("video/mp4", "video/webm").contains(file.getContentType()))
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Выберите видео в формате MP4 или WebM из этого урока"
                ));
    }

    public LessonTask requireTest(Lesson lesson, UUID taskId) {
        LessonTask task = getTask(lesson, taskId);
        if (task.getType() != LessonTaskType.TEST) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Задание не является тестом");
        }
        return task;
    }
}
