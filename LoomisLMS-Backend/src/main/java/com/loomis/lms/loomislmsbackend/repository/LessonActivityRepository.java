package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.LessonActivity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.List;
import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface LessonActivityRepository extends JpaRepository<LessonActivity, UUID> {
    List<LessonActivity> findByStudent_IdAndLesson_Module_Course_Id(UUID studentId, UUID courseId);
    List<LessonActivity> findByLesson_Module_Course_IdAndCompletedTrue(UUID courseId);

    @Modifying
    @Query(value = """
            insert into lesson_activity(id, student_id, lesson_id, completed)
            values (:id, :studentId, :lessonId, :completed)
            on conflict (student_id, lesson_id) do update
            set completed = lesson_activity.completed or excluded.completed
            """, nativeQuery = true)
    void record(UUID id, UUID studentId, UUID lessonId, boolean completed);
}
