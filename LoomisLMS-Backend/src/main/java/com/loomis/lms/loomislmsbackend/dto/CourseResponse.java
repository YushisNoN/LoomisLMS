package com.loomis.lms.loomislmsbackend.dto;

import com.loomis.lms.loomislmsbackend.entity.Course;

import java.time.LocalDateTime;
import java.util.UUID;

public record CourseResponse(
        UUID id,
        String title,
        String description,
        LocalDateTime createdAt,
        Boolean published,
        Boolean privateCourse,
        String subject,
        String author,
        Double rating
) {
    public static CourseResponse from(Course course) {
        return from(course, null);
    }

    public static CourseResponse from(Course course, Double rating) {
        return new CourseResponse(
                course.getId(),
                course.getTitle(),
                course.getDescription(),
                course.getCreatedAt(),
                course.isPublished(),
                course.isPrivateCourse(),
                course.getSubject(),
                course.getTeacher().getFirstName() + " " + course.getTeacher().getLastName(),
                rating
        );
    }
}
