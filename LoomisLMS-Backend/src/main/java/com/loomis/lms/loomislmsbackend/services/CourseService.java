package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.dto.CourseRequest;
import com.loomis.lms.loomislmsbackend.dto.CourseResponse;
import com.loomis.lms.loomislmsbackend.entity.Course;
import com.loomis.lms.loomislmsbackend.entity.User;
import com.loomis.lms.loomislmsbackend.repository.CourseRepository;
import com.loomis.lms.loomislmsbackend.repository.CourseReviewRepository;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;
import java.util.HexFormat;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.security.crypto.password.PasswordEncoder;

@Service
public class CourseService {

    @Autowired
    private CourseRepository courseRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private CourseContentDeletion contentDeletion;
    @Autowired
    private CourseReviewRepository reviews;

    @Value("${LOOMIS_COURSE_CODE_KEY:${jwt.secret}}")
    private String courseCodeKey;

    @Transactional(readOnly = true)
    public List<CourseResponse> getPublishedCourses() {
        var ratings = reviews.publishedRatings().stream().collect(java.util.stream.Collectors.toMap(
                CourseReviewRepository.Rating::getCourseId, CourseReviewRepository.Rating::getAverage));
        return courseRepository.findAllByPublishedTrue()
                .stream()
                .map(course -> CourseResponse.from(course, ratings.get(course.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CourseResponse> getTeacherCourses(UUID teacherId) {
        return courseRepository.findAllByTeacher_IdOrderByCreatedAtDesc(teacherId)
                .stream()
                .map(CourseResponse::from)
                .toList();
    }

    @Transactional
    public CourseResponse createCourse(CourseRequest request, UUID teacherId) {
        User teacher = userRepository.findById(teacherId)
                .orElseThrow(() -> new RuntimeException("Преподаватель не найден"));

        Course course = new Course();
        course.setTeacher(teacher);
        course.setPublished(false);
        applySettings(course, request);
        return CourseResponse.from(saveCourse(course));
    }

    @Transactional
    public CourseResponse updateCourse(UUID courseId, UUID teacherId, CourseRequest request) {
        Course course = ownedCourse(courseId, teacherId);
        applySettings(course, request);
        return CourseResponse.from(saveCourse(course));
    }

    @Transactional
    public void deleteCourse(UUID courseId, UUID teacherId) {
        Course course = ownedCourse(courseId, teacherId);
        contentDeletion.removeCourseDependencies(course);
        courseRepository.delete(course);
    }

    private void applySettings(Course course, CourseRequest request) {
        course.setTitle(validateText(request.title(), 150, "Название", true));
        course.setDescription(validateText(request.description(), 1000, "Описание", false));
        course.setSubject(validateText(request.subject(), 100, "Предмет", false));
        boolean privateCourse = request.privateCourse() == null ? course.isPrivateCourse() : request.privateCourse();
        String accessCode = request.accessCode() == null ? "" : request.accessCode().strip();
        if (privateCourse && accessCode.isEmpty() && course.isPrivateCourse() && course.getAccessCodeHash() != null) return;
        if (privateCourse && !accessCode.matches("[A-Za-z0-9]{4,6}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Код доступа должен содержать 4–6 латинских букв или цифр");
        }
        if (privateCourse && courseRepository.findAllByPrivateCourseTrueAndAccessCodeKeyIsNull().stream()
                .anyMatch(existing -> !existing.getId().equals(course.getId())
                        && existing.acceptsAccessCode(accessCode, passwordEncoder))) {
            throw duplicateCode();
        }
        course.setAccessCodeKey(privateCourse ? codeKey(accessCode) : null);
        course.configureAccess(privateCourse, privateCourse ? passwordEncoder.encode(accessCode) : null);
    }

    private Course saveCourse(Course course) {
        try {
            return courseRepository.saveAndFlush(course);
        } catch (DataIntegrityViolationException ex) {
            if (course.getAccessCodeKey() != null && ex.getMostSpecificCause().getMessage() != null
                    && ex.getMostSpecificCause().getMessage().contains("access_code_key")) {
                throw duplicateCode();
            }
            throw ex;
        }
    }

    private String codeKey(String code) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(courseCodeKey.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(("loomis-course-code:" + code).getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Не удалось проверить уникальность кода", ex);
        }
    }

    private static ResponseStatusException duplicateCode() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "Код уже используется другим курсом");
    }

    private static String validateText(String value, int max, String field, boolean required) {
        String text = value == null ? "" : value.strip();
        if ((required && text.isEmpty()) || text.length() > max) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, field + " превышает " + max + " символов или не заполнено");
        }
        return text.isEmpty() ? null : text;
    }

    @Transactional(readOnly = true)
    public CourseResponse getTeacherCourse(UUID courseId, UUID teacherId) {
        return CourseResponse.from(ownedCourse(courseId, teacherId));
    }

    private Course ownedCourse(UUID courseId, UUID teacherId) {
        return courseRepository
                .findManageableById(courseId, teacherId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Курс не найден"
                ));

    }

    @Transactional
    public CourseResponse publishCourse(UUID courseId, UUID teacherId) {
        Course course = courseRepository
                .findManageableById(courseId, teacherId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Курс не найден"
                ));

        course.setPublished(true);

        return CourseResponse.from(courseRepository.save(course));
    }

    @Transactional
    public CourseResponse unpublishCourse(UUID courseId, UUID teacherId) {
        Course course = courseRepository
                .findManageableById(courseId, teacherId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Курс не найден"
                ));

        course.setPublished(false);

        return CourseResponse.from(courseRepository.save(course));
    }

    @Transactional(readOnly = true)
    public CourseResponse getPublishedCourse(UUID courseId) {
        Course course = courseRepository
                .findByIdAndPublishedTrue(courseId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Опубликованный курс не найден"
                ));

        return CourseResponse.from(course);
    }

    public void requireValidAccessCode(UUID courseId, String accessCode) {
        Course course = courseRepository.findByIdAndPublishedTrue(courseId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Опубликованный курс не найден"));
        if (!course.acceptsAccessCode(accessCode, passwordEncoder)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Неверный код доступа к курсу");
        }
    }
}
