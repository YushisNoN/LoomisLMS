package com.loomis.lms.loomislmsbackend.dto;

import java.util.UUID;
import java.util.List;

public record CourseProgressResponse(UUID courseId, int completedLessons, int totalLessons, int percent,
                                     Status status, List<ModuleProgress> modules, List<LessonProgress> lessons) {
    public enum Status { NOT_STARTED, IN_PROGRESS, COMPLETED }
    public record ModuleProgress(UUID moduleId, int completedLessons, int totalLessons, Status status) {}
    public record LessonProgress(UUID lessonId, UUID moduleId, Status status, boolean available, boolean canCompleteManually) {}
}
