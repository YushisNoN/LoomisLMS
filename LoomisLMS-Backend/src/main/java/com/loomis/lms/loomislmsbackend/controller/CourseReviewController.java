package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.dto.CourseProgressResponse.Status;
import com.loomis.lms.loomislmsbackend.repository.CourseReviewRepository;
import com.loomis.lms.loomislmsbackend.services.CourseProgressService;
import com.loomis.lms.loomislmsbackend.services.CourseService;
import com.loomis.lms.loomislmsbackend.services.EnrollmentService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/courses/{courseId}/reviews")
public class CourseReviewController {
    private final CourseService courses;
    private final EnrollmentService enrollments;
    private final CourseProgressService progress;
    private final CourseReviewRepository reviews;

    public CourseReviewController(CourseService courses, EnrollmentService enrollments, CourseProgressService progress,
                                  CourseReviewRepository reviews) {
        this.courses = courses;
        this.enrollments = enrollments;
        this.progress = progress;
        this.reviews = reviews;
    }

    @GetMapping
    public Overview list(@PathVariable UUID courseId, Authentication auth) {
        courses.getPublishedCourse(courseId);
        UUID studentId = studentId(auth);
        boolean canReview = studentId != null && enrollments.isEnrolled(studentId, courseId)
                && completedModule(courseId, studentId);
        List<Review> entries = reviews.findByCourse_IdOrderByUpdatedAtDesc(courseId).stream().map(review -> {
            var student = review.getStudent();
            return new Review(review.getId(), student.getFirstName() + " " + student.getLastName(), review.getRating(),
                    review.getFeedback(), review.getUpdatedAt(), student.getId().equals(studentId));
        }).toList();
        return new Overview(entries.stream().mapToInt(Review::rating).average().orElse(0), canReview, entries);
    }

    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void review(@PathVariable UUID courseId, @Valid @RequestBody ReviewRequest request, Authentication auth) {
        UUID studentId = studentId(auth);
        if (studentId == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Отзывы доступны студентам");
        enrollments.requireEnrollment(studentId, courseId);
        courses.getPublishedCourse(courseId);
        if (!completedModule(courseId, studentId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Для отзыва завершите хотя бы один модуль");
        }
        reviews.saveReview(UUID.randomUUID(), courseId, studentId, request.rating(),
                request.feedback() == null ? "" : request.feedback().strip());
    }

    private boolean completedModule(UUID courseId, UUID studentId) {
        return progress.get(courseId, studentId).modules().stream().anyMatch(module -> module.status() == Status.COMPLETED);
    }

    private static UUID studentId(Authentication auth) {
        return auth != null && auth.getAuthorities().stream().anyMatch(role -> role.getAuthority().equals("ROLE_STUDENT"))
                ? UUID.fromString(auth.getName()) : null;
    }

    public record ReviewRequest(@NotNull @Min(1) @Max(5) Integer rating, @Size(max = 2000) String feedback) {}
    public record Review(UUID id, String author, int rating, String feedback, Instant updatedAt, boolean mine) {}
    public record Overview(double average, boolean canReview, List<Review> reviews) {}
}
