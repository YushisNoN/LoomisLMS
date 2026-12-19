package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.dto.CourseRequest;
import com.loomis.lms.loomislmsbackend.dto.CourseResponse;
import com.loomis.lms.loomislmsbackend.services.CourseService;
import com.loomis.lms.loomislmsbackend.services.EnrollmentService;
import com.loomis.lms.loomislmsbackend.services.CourseProgressService;
import com.loomis.lms.loomislmsbackend.services.CodingSubmissionService;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/courses")
public class CourseController {

    @Autowired
    private CourseService courseService;

    @Autowired
    private EnrollmentService enrollmentService;
    @Autowired private CourseProgressService progressService;
    @Autowired private CodingSubmissionService codingSubmissionService;

    @GetMapping
    public List<CourseResponse> getPublishedCourses() {
        return courseService.getPublishedCourses();
    }

    @GetMapping("/my")
    public List<CourseResponse> getTeacherCourses(Authentication authentication) {
        requireTeacher(authentication);

        UUID teacherId = UUID.fromString(authentication.getName());

        return courseService.getTeacherCourses(teacherId);
    }

    @GetMapping("/{id}/student")
    public CourseResponse getStudentCourse(@PathVariable UUID id) {
        return courseService.getPublishedCourse(id);
    }

    @GetMapping("/{id}/learning")
    public CourseResponse getLearningCourse(@PathVariable UUID id, Authentication authentication) {
        requireStudent(authentication);
        enrollmentService.requireEnrollment(UUID.fromString(authentication.getName()), id);
        return courseService.getPublishedCourse(id);
    }

    @PostMapping("/{id}/enroll")
    public ResponseEntity<Void> enroll(@PathVariable UUID id, @RequestBody(required = false) EnrollmentRequest request, Authentication authentication) {
        requireStudent(authentication);
        try {
            enrollmentService.enroll(UUID.fromString(authentication.getName()), id, request == null ? null : request.accessCode());
            return ResponseEntity.noContent().build();
        } catch (ResponseStatusException error) {
            return ResponseEntity.status(error.getStatusCode()).build();
        }
    }

    public record EnrollmentRequest(String accessCode) {}

    @DeleteMapping("/{id}/enroll")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unenroll(@PathVariable UUID id, Authentication authentication) {
        requireStudent(authentication);
        enrollmentService.unenroll(UUID.fromString(authentication.getName()), id);
    }


    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CourseResponse createCourse(@RequestBody CourseRequest request, Authentication authentication) {
        requireTeacher(authentication);

        UUID teacherId = UUID.fromString(authentication.getName());

        return courseService.createCourse(request, teacherId);
    }

    @PutMapping("/{id}/publish")
    public CourseResponse publishCourse(@PathVariable UUID id, Authentication authentication) {
        requireTeacher(authentication);

        UUID teacherId = UUID.fromString(authentication.getName());

        return courseService.publishCourse(id, teacherId);
    }

    @PutMapping("/{id}")
    public CourseResponse updateCourse(@PathVariable UUID id, @RequestBody CourseRequest request, Authentication authentication) {
        requireTeacher(authentication);
        return courseService.updateCourse(id, UUID.fromString(authentication.getName()), request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCourse(@PathVariable UUID id, Authentication authentication) {
        requireTeacher(authentication);
        courseService.deleteCourse(id, UUID.fromString(authentication.getName()));
    }

    @PutMapping("/{id}/unpublish")
    public CourseResponse unpublishCourse(@PathVariable UUID id, Authentication authentication) {
        requireTeacher(authentication);

        UUID teacherId = UUID.fromString(authentication.getName());

        return courseService.unpublishCourse(id, teacherId);
    }

    private void requireTeacher(Authentication authentication) {
        boolean isTeacher = authentication.getAuthorities()
                .stream()
                .anyMatch(authority ->
                        authority.getAuthority().equals("ROLE_TEACHER")
                );

        if (!isTeacher) {
            throw new AccessDeniedException("Недостаточно прав");
        }
    }

    private void requireStudent(Authentication authentication) {
        boolean isStudent = authentication.getAuthorities()
                .stream()
                .anyMatch(authority ->
                        authority.getAuthority().equals("ROLE_STUDENT")
                );

        if (!isStudent) {
            throw new AccessDeniedException("Недостаточно прав");
        }
    }

    @GetMapping("/{id}")
    public CourseResponse getTeacherCourse(
            @PathVariable UUID id,
            Authentication authentication
       ) {
        requireTeacher(authentication);

        UUID teacherId = UUID.fromString(authentication.getName());

        return courseService.getTeacherCourse(id, teacherId);
    }

    @GetMapping("/my/enrolled")
    public List<CourseResponse> getEnrolledCourses(Authentication authentication) {
        requireStudent(authentication);

        UUID studentId = UUID.fromString(authentication.getName());
        return enrollmentService.getEnrolledCourses(studentId);
    }

    @GetMapping("/{id}/progress")
    public com.loomis.lms.loomislmsbackend.dto.CourseProgressResponse progress(@PathVariable UUID id, Authentication authentication) {
        requireStudent(authentication);
        UUID studentId=UUID.fromString(authentication.getName());
        enrollmentService.requireEnrollment(studentId,id);
        codingSubmissionService.syncCourseVerdicts(id, studentId);
        return progressService.get(id,studentId);
    }
}
