package com.loomis.lms.loomislmsbackend.controller;

import com.loomis.lms.loomislmsbackend.dto.CourseResponse;
import com.loomis.lms.loomislmsbackend.entity.Course;
import com.loomis.lms.loomislmsbackend.entity.User;
import com.loomis.lms.loomislmsbackend.entity.UserRole;
import com.loomis.lms.loomislmsbackend.repository.CourseRepository;
import com.loomis.lms.loomislmsbackend.repository.CourseReviewRepository;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;
import com.loomis.lms.loomislmsbackend.services.CourseContentDeletion;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/moderation")
public class ModerationController {
    private static final Logger log = LoggerFactory.getLogger(ModerationController.class);
    private final UserRepository users;
    private final CourseRepository courses;
    private final CourseReviewRepository reviews;
    private final CourseContentDeletion deletion;

    public ModerationController(UserRepository users, CourseRepository courses, CourseReviewRepository reviews,
                                CourseContentDeletion deletion) {
        this.users = users;
        this.courses = courses;
        this.reviews = reviews;
        this.deletion = deletion;
    }

    @GetMapping("/users")
    public List<Account> users(Authentication auth) {
        requireModerator(auth);
        boolean admin = isAdmin(auth);
        return users.findAll().stream()
                .filter(user -> admin || user.getRole() == UserRole.STUDENT)
                .map(Account::from).toList();
    }

    @PutMapping("/users/{userId}/restrictions")
    @Transactional
    public Account restrict(@PathVariable UUID userId, @Valid @RequestBody Restrictions request, Authentication auth) {
        requireModerator(auth);
        UUID actorId = UUID.fromString(auth.getName());
        var admins = users.lockRole(UserRole.ADMIN);
        User user = findUser(userId);
        if (userId.equals(actorId) || (!isAdmin(auth) && user.getRole() != UserRole.STUDENT)) throw forbidden();
        if ((request.permanent() || request.hours() > 0) && user.getRole() == UserRole.ADMIN) {
            requireAnotherAdmin(userId, admins);
        }
        user.setBlocked(request.permanent());
        user.setBlockedUntil(request.permanent() || request.hours() == 0 ? null : Instant.now().plus(request.hours(), ChronoUnit.HOURS));
        user.setCommentsRestricted(request.commentsRestricted());
        log.info("Account restrictions changed by {} for {}", actorId, userId);
        return Account.from(user);
    }

    @PutMapping("/users/{userId}/role")
    @Transactional
    public Account role(@PathVariable UUID userId, @Valid @RequestBody RoleRequest request, Authentication auth) {
        if (!isAdmin(auth)) throw forbidden();
        var admins = users.lockRole(UserRole.ADMIN);
        User user = findUser(userId);
        if (user.getRole() == UserRole.ADMIN && request.role() != UserRole.ADMIN) requireAnotherAdmin(userId, admins);
        user.setRole(request.role());
        log.info("Account role changed by {} for {} to {}", auth.getName(), userId, request.role());
        return Account.from(user);
    }

    @GetMapping("/courses")
    @Transactional(readOnly = true)
    public List<CourseResponse> courses(Authentication auth) {
        requireModerator(auth);
        return courses.findAll().stream().map(CourseResponse::from).toList();
    }

    @PutMapping("/courses/{courseId}")
    @Transactional
    public CourseResponse updateCourse(@PathVariable UUID courseId, @Valid @RequestBody CourseMetadata request, Authentication auth) {
        requireModerator(auth);
        Course course = course(courseId);
        course.setTitle(request.title().strip());
        course.setDescription(request.description() == null ? null : request.description().strip());
        course.setSubject(request.subject() == null ? null : request.subject().strip());
        log.info("Course metadata changed by {} for {}", auth.getName(), courseId);
        return CourseResponse.from(course);
    }

    @DeleteMapping("/courses/{courseId}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeCourse(@PathVariable UUID courseId, Authentication auth) {
        requireModerator(auth);
        Course course = course(courseId);
        deletion.removeCourseDependencies(course);
        courses.delete(course);
        log.info("Course removed by {} for {}", auth.getName(), courseId);
    }

    @GetMapping("/courses/{courseId}/reviews")
    public List<ModeratedReview> listReviews(@PathVariable UUID courseId, Authentication auth) {
        requireModerator(auth);
        course(courseId);
        return reviews.findByCourse_IdOrderByUpdatedAtDesc(courseId).stream()
                .map(review -> new ModeratedReview(review.getId(),
                        review.getStudent().getFirstName() + " " + review.getStudent().getLastName(),
                        review.getRating(), review.getFeedback())).toList();
    }

    @PostMapping("/reviews/{reviewId}/remove")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void removeReview(@PathVariable UUID reviewId, @Valid @RequestBody Reason request, Authentication auth) {
        requireModerator(auth);
        var review = reviews.findById(reviewId).orElseThrow(ModerationController::missing);
        reviews.delete(review);
        log.info("Review removed by {} for {}: {}", auth.getName(), reviewId, request.reason().replaceAll("[\\r\\n]", " "));
    }

    private User findUser(UUID id) {
        return users.findById(id).orElseThrow(ModerationController::missing);
    }

    private Course course(UUID id) {
        return courses.findById(id).orElseThrow(ModerationController::missing);
    }

    private static void requireAnotherAdmin(UUID id, List<User> admins) {
        if (admins.stream().noneMatch(user -> !user.getId().equals(id) && !user.isAccessBlocked())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "В системе должен оставаться хотя бы один активный администратор");
        }
    }

    private static void requireModerator(Authentication auth) {
        if (!isAdmin(auth) && auth.getAuthorities().stream().noneMatch(role -> role.getAuthority().equals("ROLE_MODERATOR"))) {
            throw forbidden();
        }
    }

    private static boolean isAdmin(Authentication auth) {
        return auth.getAuthorities().stream().anyMatch(role -> role.getAuthority().equals("ROLE_ADMIN"));
    }

    private static ResponseStatusException forbidden() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, "Недостаточно прав");
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Запись не найдена");
    }

    public record Account(UUID id, String name, String email, UserRole role, boolean blocked, Instant blockedUntil,
                          boolean commentsRestricted) {
        static Account from(User user) {
            return new Account(user.getId(), user.getFirstName() + " " + user.getLastName(), user.getEmail(), user.getRole(),
                    user.isBlocked(), user.getBlockedUntil(), user.isCommentsRestricted());
        }
    }
    public record Restrictions(boolean permanent, @Min(0) @Max(8760) int hours, boolean commentsRestricted) {}
    public record RoleRequest(@NotNull UserRole role) {}
    public record CourseMetadata(@NotBlank @Size(max = 150) String title, @Size(max = 1000) String description,
                                 @Size(max = 100) String subject) {}
    public record ModeratedReview(UUID id, String author, int rating, String feedback) {}
    public record Reason(@NotBlank @Size(max = 300) String reason) {}

    @ExceptionHandler(ResponseStatusException.class)
    public org.springframework.http.ResponseEntity<org.springframework.http.ProblemDetail> error(ResponseStatusException ex) {
        return org.springframework.http.ResponseEntity.status(ex.getStatusCode()).body(ex.getBody());
    }
}
