package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.Course;
import com.loomis.lms.loomislmsbackend.entity.Lesson;
import com.loomis.lms.loomislmsbackend.entity.LessonFile;
import com.loomis.lms.loomislmsbackend.repository.CourseEnrollmentRepository;
import com.loomis.lms.loomislmsbackend.repository.LessonFileRepository;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class CourseContentDeletion {
    private final EntityManager entities;
    private final LessonFileRepository files;
    private final CourseEnrollmentRepository enrollments;
    private final FileStorageService storage;

    public CourseContentDeletion(EntityManager entities, LessonFileRepository files,
                                 CourseEnrollmentRepository enrollments, FileStorageService storage) {
        this.entities = entities;
        this.files = files;
        this.enrollments = enrollments;
        this.storage = storage;
    }

    public void removeCourseDependencies(Course course) {
        enrollments.removeForCourse(course.getId());
        removeLessonFiles(course.getModules().stream().flatMap(module -> module.getLessons().stream()).toList());
    }

    public void removeLessonFiles(List<Lesson> lessons) {
        if (lessons.isEmpty()) return;
        List<UUID> lessonIds = lessons.stream().map(Lesson::getId).toList();
        List<LessonFile> media = files.findAllByLesson_IdIn(lessonIds);
        if (media.isEmpty()) return;
        entities.createQuery("update LessonTask t set t.mediaFile = null where t.lesson.id in :lessonIds")
                .setParameter("lessonIds", lessonIds).executeUpdate();
        media.forEach(storage::queueDeletion);
        files.deleteAllInBatch(media);
    }
}
