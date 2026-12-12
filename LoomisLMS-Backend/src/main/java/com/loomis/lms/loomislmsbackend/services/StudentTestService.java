package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.dto.test.StudentTestQuestionResponse;
import com.loomis.lms.loomislmsbackend.dto.test.StudentTestResult;
import com.loomis.lms.loomislmsbackend.dto.test.StudentTestSubmissionRequest;
import com.loomis.lms.loomislmsbackend.dto.test.StudentTestSubmissionRequest.Answer;
import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.QuestionType;
import com.loomis.lms.loomislmsbackend.entity.TestAnswerOption;
import com.loomis.lms.loomislmsbackend.entity.TestAttempt;
import com.loomis.lms.loomislmsbackend.entity.TestAttempt.QuestionResult;
import com.loomis.lms.loomislmsbackend.entity.TestQuestion;
import com.loomis.lms.loomislmsbackend.repository.TestAttemptRepository;
import com.loomis.lms.loomislmsbackend.repository.TestQuestionRepository;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class StudentTestService {

    private final LessonService lessonService;
    private final LessonTaskService taskService;
    private final EnrollmentService enrollmentService;
    private final TestQuestionRepository questionRepository;
    private final TestAttemptRepository attemptRepository;
    private final UserRepository userRepository;

    public StudentTestService(
            LessonService lessonService,
            LessonTaskService taskService,
            EnrollmentService enrollmentService,
            TestQuestionRepository questionRepository,
            TestAttemptRepository attemptRepository,
            UserRepository userRepository
    ) {
        this.lessonService = lessonService;
        this.taskService = taskService;
        this.enrollmentService = enrollmentService;
        this.questionRepository = questionRepository;
        this.attemptRepository = attemptRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<StudentTestQuestionResponse> getQuestions(
            UUID courseId, UUID moduleId, UUID lessonId, UUID taskId, UUID studentId
    ) {
        Lesson lesson = requireEnrolledLesson(courseId, moduleId, lessonId, studentId);
        return readQuestions(lesson, taskId);
    }

    @Transactional(readOnly = true)
    public List<StudentTestQuestionResponse> previewQuestions(
            UUID courseId, UUID moduleId, UUID lessonId, UUID taskId, UUID teacherId
    ) {
        Lesson lesson = lessonService.getLesson(courseId, moduleId, lessonId, teacherId);
        return readQuestions(lesson, taskId);
    }

    private List<StudentTestQuestionResponse> readQuestions(Lesson lesson, UUID taskId) {
        LessonTask task = taskService.requireTest(lesson, taskId);
        return questionRepository.findAllByTaskOrderByPositionAsc(task)
                .stream()
                .map(StudentTestQuestionResponse::from)
                .toList();
    }

    @Transactional
    public StudentTestResult submit(
            UUID courseId, UUID moduleId, UUID lessonId, UUID taskId, UUID studentId,
            StudentTestSubmissionRequest request
    ) {
        Lesson lesson = requireEnrolledLesson(courseId, moduleId, lessonId, studentId);
        LessonTask task = taskService.requireTest(lesson, taskId);
        List<QuestionResult> results = gradeAnswers(task, request.answers());
        TestAttempt attempt = new TestAttempt(task, userRepository.getReferenceById(studentId), results);
        return StudentTestResult.from(attemptRepository.save(attempt));
    }

    @Transactional(readOnly = true)
    public StudentTestResult submitPreview(
            UUID courseId, UUID moduleId, UUID lessonId, UUID taskId, UUID teacherId,
            StudentTestSubmissionRequest request
    ) {
        Lesson lesson = lessonService.getLesson(courseId, moduleId, lessonId, teacherId);
        LessonTask task = taskService.requireTest(lesson, taskId);
        return StudentTestResult.preview(gradeAnswers(task, request.answers()));
    }

    private List<QuestionResult> gradeAnswers(LessonTask task, List<Answer> submittedAnswers) {
        List<TestQuestion> questions =
                questionRepository.findAllByTaskOrderByPositionAsc(task);
        if (questions.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "В тесте нет вопросов");
        }

        Map<UUID, Answer> answers = new HashMap<>();
        for (Answer answer : submittedAnswers) {
            if (answers.putIfAbsent(answer.questionId(), answer) != null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Ответ на вопрос повторяется"
                );
            }
        }

        List<QuestionResult> results = new ArrayList<>();
        for (TestQuestion question : questions) {
            Answer answer = answers.remove(question.getId());
            results.add(gradeQuestion(question, answer));
        }
        if (!answers.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Вопрос не входит в тест");
        }

        return results;
    }

    @Transactional(readOnly = true)
    public Optional<StudentTestResult> getLatestAttempt(
            UUID courseId, UUID moduleId, UUID lessonId, UUID taskId, UUID studentId
    ) {
        Lesson lesson = requireEnrolledLesson(courseId, moduleId, lessonId, studentId);
        LessonTask task = taskService.requireTest(lesson, taskId);
        return attemptRepository.findFirstByTaskAndStudent_IdOrderBySubmittedAtDesc(
                task, studentId
        ).map(StudentTestResult::from);
    }

    private Lesson requireEnrolledLesson(UUID courseId, UUID moduleId, UUID lessonId, UUID studentId) {
        Lesson lesson = lessonService.getPublishedLesson(courseId, moduleId, lessonId);
        enrollmentService.requireEnrollment(studentId, courseId);
        return lesson;
    }

    private QuestionResult gradeQuestion(TestQuestion question, Answer answer) {
        List<TestAnswerOption> correctOptions = question.getOptions().stream()
                .filter(option -> Boolean.TRUE.equals(option.getCorrect()))
                .toList();
        List<String> correctAnswers = question.getType() == QuestionType.TEXT
                ? List.copyOf(question.getAcceptedTextAnswers())
                : correctOptions.stream().map(TestAnswerOption::getText).toList();
        boolean correct = answer != null && isCorrect(question, answer, correctOptions);
        return new QuestionResult(question.getId(), question.getQuestion(), correct, correctAnswers);
    }

    private boolean isCorrect(TestQuestion question, Answer answer, List<TestAnswerOption> correctOptions) {
        List<UUID> selected = answer.selectedOptionIds() == null
                ? List.of()
                : answer.selectedOptionIds();
        String text = answer.textAnswer() == null ? "" : answer.textAnswer().trim();

        if (question.getType() == QuestionType.TEXT) {
            if (!selected.isEmpty()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Ожидается текстовый ответ"
                );
            }
            return !text.isEmpty() && question.getAcceptedTextAnswers().contains(text);
        }

        if (!text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ожидается выбор вариантов");
        }
        if (question.getType() == QuestionType.SINGLE_CHOICE && selected.size() > 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ожидается один вариант");
        }

        Set<UUID> selectedIds = new HashSet<>(selected);
        Set<UUID> allowedIds = question.getOptions().stream()
                .map(TestAnswerOption::getId)
                .collect(Collectors.toSet());
        if (selectedIds.size() != selected.size() || !allowedIds.containsAll(selectedIds)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Недопустимые варианты ответа"
            );
        }

        Set<UUID> correctIds = correctOptions.stream()
                .map(TestAnswerOption::getId)
                .collect(Collectors.toSet());
        return !selectedIds.isEmpty() && selectedIds.equals(correctIds);
    }
}
