package com.loomis.lms.loomislmsbackend.dto;

public record CourseRequest(
        String title,
        String description,
        Boolean privateCourse,
        String accessCode,
        String subject
) {}
