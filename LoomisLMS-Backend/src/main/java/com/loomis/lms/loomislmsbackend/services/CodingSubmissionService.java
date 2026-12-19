package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.CodingSubmission;
import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.LessonTaskType;
import com.loomis.lms.loomislmsbackend.repository.CodingSubmissionRepository;
import com.loomis.lms.loomislmsbackend.repository.LessonTaskRepository;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class CodingSubmissionService {
    private static final Set<String> UNFINISHED_VERDICTS = Set.of(
            "PENDING", "QUEUED", "COMPILING", "RUNNING", "PD", "CG", "CD", "RU", "AV", "PR");

    private final LessonService lessons;
    private final LessonTaskRepository tasks;
    private final CodingSubmissionRepository submissions;
    private final UserRepository users;
    private final ProgrammingLanguageCatalog languages;
    private final EjudgeClient ejudge;
    private final EjudgeProvisioningService provisioning;

    public CodingSubmissionService(LessonService lessons,
                                   LessonTaskRepository tasks, CodingSubmissionRepository submissions,
                                   UserRepository users, ProgrammingLanguageCatalog languages, EjudgeClient ejudge,
                                   EjudgeProvisioningService provisioning) {
        this.provisioning = provisioning;
        this.lessons = lessons; this.tasks = tasks;
        this.submissions = submissions; this.users = users; this.languages = languages; this.ejudge = ejudge;
    }

    @Transactional
    public SubmissionResponse submit(UUID courseId, UUID moduleId, UUID lessonId, UUID taskId,
                                     UUID studentId, String code, String languageId) {
        lessons.getStudentLesson(courseId, moduleId, lessonId, studentId);
        LessonTask task = requireCodingTask(lessonId, taskId);
        if (code == null || code.isBlank() || code.length() > 65536) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Код должен содержать от 1 до 65 536 символов");
        }
        if (task.getEjudgeContestId() == null || task.getEjudgeProblemName() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Преподаватель ещё не связал задачу с задачей Ejudge");
        }
        if (task.getMaxAttempts() > 0 && submissions.countByTask_IdAndStudent_Id(taskId, studentId) >= task.getMaxAttempts()) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Лимит попыток для этой задачи исчерпан");
        }
        validateLanguage(task, languageId);
        provisioning.ensureReady(task);
        int runId = ejudge.submit(task.getEjudgeContestId(), task.getEjudgeProblemName(), languageId, code, studentId.toString());
        return response(submissions.save(new CodingSubmission(task, users.getReferenceById(studentId), code, languageId, runId)));
    }

    @Transactional
    public List<SubmissionResponse> list(UUID courseId, UUID moduleId, UUID lessonId, UUID taskId, UUID studentId) {
        lessons.getStudentLesson(courseId, moduleId, lessonId, studentId);
        requireCodingTask(lessonId, taskId);
        return submissions.findAllByTask_IdAndStudent_IdOrderBySubmittedAtDesc(taskId, studentId)
                .stream().map(this::refreshAndRespond).toList();
    }

    public void syncCourseVerdicts(UUID courseId, UUID studentId) {
        syncVerdicts(submissions.findCourseRunsToSync(courseId, studentId, UNFINISHED_VERDICTS));
    }

    public void syncLessonVerdicts(UUID lessonId, UUID studentId) {
        syncVerdicts(submissions.findLessonRunsToSync(lessonId, studentId, UNFINISHED_VERDICTS));
    }

    private void syncVerdicts(List<CodingSubmissionRepository.RunToSync> pendingRuns) {
        for (var run : pendingRuns) {
            EjudgeClient.EjudgeStatus verdict;
            try {
                verdict = ejudge.status(run.getContestId(), run.getRunId());
            } catch (ResponseStatusException ex) {
                // A missing remote run does not prevent recovering other results.
                if (ex.getCause() != null || ex.getStatusCode() == HttpStatus.SERVICE_UNAVAILABLE) return;
                continue;
            }
            if (!verdict.status().equals(run.getStatus())) {
                submissions.updateSyncedVerdict(run.getId(), run.getStatus(), verdict.status(), verdict.details());
            }
        }
    }

    public PreviewResponse preview(UUID courseId, UUID moduleId, UUID lessonId, UUID taskId,
                                   UUID userId, boolean teacher, String code, String languageId, String input) {
        Lesson lesson;
        if (teacher) lesson = lessons.getLesson(courseId, moduleId, lessonId, userId);
        else {
            lesson = lessons.getStudentLesson(courseId, moduleId, lessonId, userId);
        }
        LessonTask task = requireCodingTask(lesson.getId(), taskId);
        if (task.getEjudgeContestId() == null || task.getEjudgeProblemName() == null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Укажите контест и задачу Ejudge перед предпросмотром");
        validateLanguage(task, languageId);
        provisioning.ensureReady(task);
        int submitId = ejudge.preview(task.getEjudgeContestId(), task.getEjudgeProblemName(), languageId,
                code == null ? "" : code, input == null ? "" : input);
        return new PreviewResponse(submitId, "PENDING", "", "", "Запуск принят Ejudge", false);
    }

    public EjudgeClient.PreviewStatus previewStatus(UUID courseId, UUID moduleId, UUID lessonId, UUID taskId,
                                                    UUID userId, boolean teacher, int submitId) {
        Lesson lesson;
        if (teacher) lesson = lessons.getLesson(courseId, moduleId, lessonId, userId);
        else {
            lesson = lessons.getStudentLesson(courseId, moduleId, lessonId, userId);
        }
        LessonTask task = requireCodingTask(lesson.getId(), taskId);
        if (task.getEjudgeContestId() == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "Не настроен контест Ejudge");
        return ejudge.previewStatus(task.getEjudgeContestId(), submitId);
    }

    private SubmissionResponse refreshAndRespond(CodingSubmission submission) {
        try {
            EjudgeClient.EjudgeStatus remote = ejudge.status(submission.getTask().getEjudgeContestId(), submission.getRunId());
            submission.updateStatus(remote.status(), remote.details());
            submissions.save(submission);
        } catch (RuntimeException ignored) {
            // Keep the latest known Ejudge result available while the judge is restarting.
        }
        return response(submission);
    }

    private LessonTask requireCodingTask(UUID lessonId, UUID taskId) {
        LessonTask task = tasks.findByIdAndLesson_Id(taskId, lessonId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Задача не найдена"));
        if (task.getType() != LessonTaskType.CODING_TASK)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Это не задача с кодом");
        return task;
    }

    private void validateLanguage(LessonTask task, String languageId) {
        boolean configured = languages.available().stream().anyMatch(language -> language.id().equals(languageId));
        if (!configured || (!task.getLanguageIds().isEmpty() && !task.getLanguageIds().contains(languageId)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Этот язык программирования недоступен для задачи");
    }

    private SubmissionResponse response(CodingSubmission submission) {
        return new SubmissionResponse(submission.getId(), submission.getRunId(), submission.getLanguageId(),
                submission.getStatus(), submission.getStatusDetails(), submission.getSourceCode(), submission.getSubmittedAt());
    }

    public record SubmissionResponse(UUID id, Integer runId, String languageId, String status,
                                     String details, String sourceCode, java.time.Instant submittedAt) {}
    public record PreviewResponse(int submitId, String status, String output, String error, String details, boolean completed) {}
}
