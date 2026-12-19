package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.dto.CourseProgressResponse;
import com.loomis.lms.loomislmsbackend.dto.CourseProgressResponse.LessonProgress;
import com.loomis.lms.loomislmsbackend.dto.CourseProgressResponse.ModuleProgress;
import com.loomis.lms.loomislmsbackend.dto.CourseProgressResponse.Status;
import com.loomis.lms.loomislmsbackend.entity.*;
import com.loomis.lms.loomislmsbackend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CourseProgressService {
    public enum TaskOutcome {
        INCORRECT, PARTIAL, PASSED
    }

    private static final Set<String> FAILED_VERDICTS = Set.of(
            "WA", "PE", "CE", "RT", "TL", "WT", "ML", "SE", "RE", "TLE", "MLE");

    private final CourseRepository courses;
    private final CodingSubmissionRepository coding;
    private final TestAttemptRepository tests;
    private final LessonActivityRepository activity;
    private final WrittenAttemptRepository written;

    public CourseProgressService(CourseRepository courses, CodingSubmissionRepository coding, TestAttemptRepository tests,
                                 LessonActivityRepository activity, WrittenAttemptRepository written) {
        this.courses = courses;
        this.coding = coding;
        this.tests = tests;
        this.activity = activity;
        this.written = written;
    }

    @Transactional(readOnly = true)
    public Map<UUID, TaskOutcome> taskOutcomes(UUID lessonId, UUID studentId) {
        return taskOutcomes(List.of(lessonId), studentId);
    }

    private Map<UUID, TaskOutcome> taskOutcomes(List<UUID> lessonIds, UUID studentId) {
        Map<UUID, TaskOutcome> outcomes = new HashMap<>();
        if (lessonIds.isEmpty()) return outcomes;
        for (var verdict : coding.findTaskVerdicts(lessonIds, studentId)) {
            String status = verdict.getStatus();
            TaskOutcome outcome = switch (status) {
                case "OK", "AC" -> TaskOutcome.PASSED;
                case "PT" -> TaskOutcome.PARTIAL;
                default -> FAILED_VERDICTS.contains(status) ? TaskOutcome.INCORRECT : null;
            };
            if (outcome != null) outcomes.merge(verdict.getTaskId(), outcome, CourseProgressService::best);
        }
        for (var result : tests.findTaskResults(lessonIds, studentId)) {
            if (result.getTotalQuestions() <= 0) continue;
            TaskOutcome outcome = result.getCorrectCount() == result.getTotalQuestions() ? TaskOutcome.PASSED
                    : result.getCorrectCount() > 0 ? TaskOutcome.PARTIAL : TaskOutcome.INCORRECT;
            outcomes.merge(result.getTaskId(), outcome, CourseProgressService::best);
        }
        for (var result : written.findOutcomes(lessonIds, studentId)) {
            outcomes.merge(result.getTaskId(), Boolean.TRUE.equals(result.getAccepted()) ? TaskOutcome.PASSED : TaskOutcome.INCORRECT,
                    CourseProgressService::best);
        }
        return outcomes;
    }

    private static TaskOutcome best(TaskOutcome previous, TaskOutcome next) {
        return previous.compareTo(next) >= 0 ? previous : next;
    }
    @Transactional(readOnly = true)
    public CourseProgressResponse get(UUID courseId, UUID studentId) {
        Course course = courses.findById(courseId).orElseThrow();
        List<Lesson> lessons = course.getModules().stream().flatMap(module -> module.getLessons().stream()).toList();
        Map<UUID, TaskOutcome> outcomes = taskOutcomes(lessons.stream().map(Lesson::getId).toList(), studentId);
        Map<UUID, Boolean> visited = new HashMap<>();
        for (var entry : activity.findByStudent_IdAndLesson_Module_Course_Id(studentId, courseId)) {
            visited.put(entry.getLesson().getId(), entry.isCompleted());
        }
        Set<UUID> manuallyCompleted = new HashSet<>();
        visited.forEach((id, completed) -> { if (completed) manuallyCompleted.add(id); });
        Set<UUID> completedIds = completedLessonIds(lessons, outcomes, manuallyCompleted);
        List<LessonProgress> lessonStates = new ArrayList<>();
        List<ModuleProgress> moduleStates = new ArrayList<>();
        for (var module : course.getModules()) {
            int moduleCompleted = 0;
            boolean moduleStarted = false;
            for (Lesson lesson : module.getLessons()) {
                boolean manual = lesson.getTasks().stream().noneMatch(CourseProgressService::isGraded);
                boolean complete = completedIds.contains(lesson.getId());
                boolean started = visited.containsKey(lesson.getId())
                        || lesson.getTasks().stream().anyMatch(task -> outcomes.containsKey(task.getId()));
                Status status = complete ? Status.COMPLETED : started ? Status.IN_PROGRESS : Status.NOT_STARTED;
                lessonStates.add(new LessonProgress(lesson.getId(), module.getId(), status, true, manual));
                if (complete) moduleCompleted++;
                moduleStarted |= complete || started;
            }
            int moduleSize = module.getLessons().size();
            moduleStates.add(new ModuleProgress(module.getId(), moduleCompleted, moduleSize, aggregate(moduleCompleted, moduleSize, moduleStarted)));
        }
        int completed = moduleStates.stream().mapToInt(ModuleProgress::completedLessons).sum();
        int total = lessons.size();
        boolean started = lessonStates.stream().anyMatch(lesson -> lesson.status() != Status.NOT_STARTED);
        return new CourseProgressResponse(courseId, completed, total, total == 0 ? 0 : Math.round(completed * 100f / total),
                aggregate(completed, total, started), moduleStates, lessonStates);
    }

    @Transactional
    public void recordActivity(UUID courseId, UUID lessonId, UUID studentId, boolean complete) {
        LessonProgress lesson = get(courseId, studentId).lessons().stream()
                .filter(item -> item.lessonId().equals(lessonId)).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Урок не найден"));
        if (complete && !lesson.canCompleteManually() && lesson.status() != Status.COMPLETED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Сначала выполните задания урока");
        }
        activity.record(UUID.randomUUID(), studentId, lessonId, complete && lesson.canCompleteManually());
    }

    public static Set<UUID> completedLessonIds(List<Lesson> lessons, Map<UUID, TaskOutcome> outcomes, Set<UUID> manual) {
        Set<UUID> completed = new HashSet<>();
        for (Lesson lesson : lessons) {
            if (isCompleted(lesson, outcomes, manual.contains(lesson.getId()))) {
                completed.add(lesson.getId());
            }
        }
        return completed;
    }

    private static boolean isCompleted(Lesson lesson, Map<UUID, TaskOutcome> outcomes, boolean manualCompletion) {
        List<LessonTask> graded = lesson.getTasks().stream().filter(CourseProgressService::isGraded).toList();
        return graded.isEmpty() ? manualCompletion
                : graded.stream().allMatch(task -> countsAsCompleted(task, outcomes.get(task.getId())));
    }

    private static boolean isGraded(LessonTask task) {
        return task.getType() == LessonTaskType.TEST || task.getType() == LessonTaskType.CODING_TASK
                || task.getType() == LessonTaskType.WRITTEN;
    }

    private static Status aggregate(int complete, int total, boolean started) {
        return total > 0 && complete == total ? Status.COMPLETED : started ? Status.IN_PROGRESS : Status.NOT_STARTED;
    }

    private static boolean countsAsCompleted(LessonTask task, TaskOutcome outcome) {
        return switch (task.getType()) {
            case TEST, WRITTEN -> outcome == TaskOutcome.PASSED;
            case CODING_TASK -> outcome == TaskOutcome.PASSED || outcome == TaskOutcome.PARTIAL;
            default -> true;
        };
    }
}
