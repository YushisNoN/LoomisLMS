package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.dto.CourseResponse;
import com.loomis.lms.loomislmsbackend.repository.CourseEnrollmentRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;


@Service
public class EnrollmentService {

    private final CourseService courseService;
    private final CourseEnrollmentRepository enrollmentRepository;

    public EnrollmentService(
            CourseService courseService,
            CourseEnrollmentRepository enrollmentRepository
    ) {
        this.courseService = courseService;
        this.enrollmentRepository = enrollmentRepository;
    }

    @Transactional
    public void enroll(UUID studentId, UUID courseId, String accessCode) {
        courseService.getPublishedCourse(courseId);
        courseService.requireValidAccessCode(courseId, accessCode);
        enrollmentRepository.enroll(UUID.randomUUID(), courseId, studentId);
    }

    @Transactional
    public void unenroll(UUID studentId, UUID courseId) {
        enrollmentRepository.unenroll(courseId, studentId);
    }

    @Transactional(readOnly = true)
    public boolean isEnrolled(UUID studentId, UUID courseId) {
        return enrollmentRepository.existsByCourse_IdAndStudent_Id(courseId, studentId);
    }

    @Transactional(readOnly = true)
    public void requireEnrollment(UUID studentId, UUID courseId) {
        if (!enrollmentRepository.existsByCourse_IdAndStudent_Id(courseId, studentId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Сначала запишитесь на курс");
        }
    }

    @Transactional(readOnly = true)
    public List<CourseResponse> getEnrolledCourses(UUID studentId) {
        return enrollmentRepository.findAllByStudent_Id(studentId)
                .stream()
                .map(enrollment -> CourseResponse.from(enrollment.getCourse()))
                .toList();
    }
}
