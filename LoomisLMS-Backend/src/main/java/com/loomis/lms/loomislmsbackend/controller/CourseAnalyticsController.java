package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.entity.*;
import com.loomis.lms.loomislmsbackend.repository.*;
import com.loomis.lms.loomislmsbackend.services.CourseProgressService;
import com.loomis.lms.loomislmsbackend.services.CourseProgressService.TaskOutcome;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@RestController
@RequestMapping("/api/courses/{courseId}/analytics")
public class CourseAnalyticsController {
    private final CourseRepository courses;
    private final CourseEnrollmentRepository enrollments;
    private final CodingSubmissionRepository submissions;
    private final TestAttemptRepository attempts;
    private final LessonActivityRepository activity;
    private final WrittenAttemptRepository written;

    public CourseAnalyticsController(CourseRepository courses, CourseEnrollmentRepository enrollments,
                                     CodingSubmissionRepository submissions, TestAttemptRepository attempts,
                                     LessonActivityRepository activity, WrittenAttemptRepository written) {
        this.courses = courses;
        this.enrollments = enrollments;
        this.submissions = submissions;
        this.attempts = attempts;
        this.activity = activity;
        this.written = written;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Analytics analytics(@PathVariable UUID courseId, Authentication auth) {
        Course course = ownedCourse(courseId, auth);
        List<Lesson> lessons = course.getModules().stream().flatMap(module -> module.getLessons().stream()).toList();
        List<Run> runs = Stream.of(
                submissions.findAllByTask_Lesson_Module_Course_IdOrderBySubmittedAtDesc(courseId).stream().map(this::codingRun),
                attempts.findAllByTask_Lesson_Module_Course_IdOrderBySubmittedAtDesc(courseId).stream().map(this::testRun),
                written.findAllByTask_Lesson_Module_Course_Id(courseId).stream().map(this::writtenRun)
        ).flatMap(stream -> stream).sorted(Comparator.comparing(Run::submittedAt).reversed()).toList();
        var runsByStudent = runs.stream().collect(Collectors.groupingBy(Run::studentId));
        var runsByTask = runs.stream().collect(Collectors.groupingBy(Run::taskId));
        var completedByStudent = activity.findByLesson_Module_Course_IdAndCompletedTrue(courseId).stream()
                .collect(Collectors.groupingBy(item -> item.getStudent().getId(),
                        Collectors.mapping(item -> item.getLesson().getId(), Collectors.toSet())));

        Map<UUID, Set<UUID>> completedLessonsByStudent = new HashMap<>();

        List<Student> students = enrollments.findAllByCourse_Id(courseId).stream()
                .map(CourseEnrollment::getStudent)
                .map(student -> {
                    List<Run> studentRuns = runsByStudent.getOrDefault(student.getId(), List.of());
                    Map<UUID, TaskOutcome> best = bestOutcomes(studentRuns);
                    Set<UUID> completed = CourseProgressService.completedLessonIds(lessons, best,
                            completedByStudent.getOrDefault(student.getId(), Set.of()));
                    completedLessonsByStudent.put(student.getId(), completed);
                    long solved = best.values().stream().filter(outcome -> outcome == TaskOutcome.PASSED).count();
                    return new Student(student.getId(), name(student), studentRuns.size(),
                            studentRuns.stream().filter(Run::accepted).count(), solved, completed.size());
                })
                .sorted(Comparator.comparing(Student::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
        List<Task> tasks = lessons.stream().flatMap(lesson -> lesson.getTasks().stream())
                .filter(task -> task.getType() == LessonTaskType.CODING_TASK || task.getType() == LessonTaskType.TEST
                        || task.getType() == LessonTaskType.WRITTEN)
                .map(task -> {
                    List<Run> taskRuns = runsByTask.getOrDefault(task.getId(), List.of());
                    return new Task(task.getId(), title(task), task.getLesson().getTitle(), task.getType(),
                            taskRuns.size(), taskRuns.stream().filter(Run::accepted).count());
                }).toList();
        List<ModuleSummary> moduleProgress = course.getModules().stream().map(module -> {
            List<UUID> moduleLessons = module.getLessons().stream().map(Lesson::getId).toList();
            long completed = moduleLessons.isEmpty() ? 0 : completedLessonsByStudent.values().stream()
                    .filter(ids -> ids.containsAll(moduleLessons)).count();
            return new ModuleSummary(module.getId(), module.getTitle(), moduleLessons.size(), completed);
        }).toList();
        return new Analytics(students.size(), runs.size(), course.getModules().size(), lessons.size(),
                students, tasks, runs, moduleProgress);
    }

    @GetMapping("/attempts/{type}/{attemptId}")
    @Transactional(readOnly = true)
    public AttemptDetails details(@PathVariable UUID courseId, @PathVariable LessonTaskType type,
                                  @PathVariable UUID attemptId, Authentication auth) {
        ownedCourse(courseId, auth);
        return switch (type) {
            case CODING_TASK -> submissions.findByIdAndTask_Lesson_Module_Course_Id(attemptId, courseId)
                    .map(run -> new AttemptDetails(run.getSourceCode(), List.of())).orElseThrow(this::missingAttempt);
            case TEST -> attempts.findByIdAndTask_Lesson_Module_Course_Id(attemptId, courseId)
                    .map(run -> new AttemptDetails(null, run.getQuestionResults() == null ? List.of()
                            : run.getQuestionResults().stream().map(q -> new Question(q.question(), q.correct())).toList()))
                    .orElseThrow(this::missingAttempt);
            case WRITTEN -> written.findByIdAndTask_Lesson_Module_Course_Id(attemptId, courseId)
                    .map(run -> new AttemptDetails(run.getAnswer(), List.of())).orElseThrow(this::missingAttempt);
            default -> throw missingAttempt();
        };
    }

    private Course ownedCourse(UUID courseId, Authentication auth) {
        if (auth.getAuthorities().stream().noneMatch(role -> role.getAuthority().equals("ROLE_TEACHER"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Аналитика доступна преподавателю");
        }
        return courses.findManageableById(courseId, UUID.fromString(auth.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Курс не найден"));
    }

    private ResponseStatusException missingAttempt() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Попытка не найдена");
    }

    private Map<UUID, TaskOutcome> bestOutcomes(List<Run> runs) {
        Map<UUID, TaskOutcome> best = new HashMap<>();
        for (Run run : runs) {
            if (run.accepted()) best.put(run.taskId(), TaskOutcome.PASSED);
            else if (run.status().equals("PT")) best.putIfAbsent(run.taskId(), TaskOutcome.PARTIAL);
        }
        return best;
    }

    private Run codingRun(CodingSubmission submission) {
        var task = submission.getTask();
        var student = submission.getStudent();
        String status = submission.getStatus().toUpperCase(Locale.ROOT);
        return new Run(submission.getId(), student.getId(), name(student), task.getId(), title(task), task.getType(),
                status, status.equals("OK") || status.equals("AC"), submission.getStatusDetails(), submission.getLanguageId(),
                submission.getSubmittedAt());
    }

    private Run testRun(TestAttempt attempt) {
        var task = attempt.getTask();
        var student = attempt.getStudent();
        boolean passed = attempt.getTotalQuestions() > 0 && attempt.getCorrectCount() == attempt.getTotalQuestions();
        String status = passed ? "OK" : attempt.getCorrectCount() > 0 ? "PT" : "WA";
        String score = attempt.getCorrectCount() + " из " + attempt.getTotalQuestions() + " правильных ответов";
        return new Run(attempt.getId(), student.getId(), name(student), task.getId(), title(task), task.getType(),
                status, passed, score, null, attempt.getSubmittedAt());
    }

    private Run writtenRun(WrittenAttempt attempt) {
        var task = attempt.getTask();
        var student = attempt.getStudent();
        boolean passed = Boolean.TRUE.equals(attempt.getAccepted());
        String status = attempt.getAccepted() == null ? "PENDING" : passed ? "OK" : "WA";
        return new Run(attempt.getId(), student.getId(), name(student), task.getId(), title(task),
                task.getType(), status, passed, attempt.getFeedback(), null, attempt.getSubmittedAt());
    }

    private static String title(LessonTask task) {
        if (task.getTitle() != null && !task.getTitle().isBlank()) return task.getTitle();
        return task.getType() == LessonTaskType.TEST ? "Тест без названия" : "Задача без названия";
    }

    private static String name(User user) {
        return user.getFirstName() + " " + user.getLastName();
    }

    public record Student(UUID id, String name, int submissions, long accepted, long solved, int completedLessons) {}
    public record Task(UUID id, String title, String lesson, LessonTaskType type, int submissions, long accepted) {}
    public record Run(UUID id, UUID studentId, String student, UUID taskId, String task, LessonTaskType type,
                      String status, boolean accepted, String details, String language, Instant submittedAt) {}
    public record Analytics(int studentCount, int submissionCount, int moduleCount, int lessonCount,
                            List<Student> students, List<Task> tasks, List<Run> submissions, List<ModuleSummary> moduleProgress) {}
    public record ModuleSummary(UUID id, String title, int lessons, long completedStudents) {}
    public record AttemptDetails(String sourceCode, List<Question> questions) {}
    public record Question(String text, boolean correct) {}
}
