package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.repository.CourseEnrollmentRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
    public void enroll(UUID studentId, UUID courseId) {
        courseService.getPublishedCourse(courseId);
        enrollmentRepository.enroll(UUID.randomUUID(), courseId, studentId);
    }

    @Transactional(readOnly = true)
    public void requireEnrollment(UUID studentId, UUID courseId) {
        if (!enrollmentRepository.existsByCourse_IdAndStudent_Id(courseId, studentId)) {
            throw new AccessDeniedException("Нужно записаться на курс");
        }
    }
}
