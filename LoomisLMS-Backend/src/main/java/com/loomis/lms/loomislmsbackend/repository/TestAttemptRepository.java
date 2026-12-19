package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import com.loomis.lms.loomislmsbackend.entity.TestAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.Optional;
import java.util.Collection;
import java.util.UUID;
import java.util.List;

@RepositoryRestResource(exported = false)
public interface TestAttemptRepository extends JpaRepository<TestAttempt, UUID> {
    @Query("""
            select distinct a.task.id as taskId, a.correctCount as correctCount, a.totalQuestions as totalQuestions
            from TestAttempt a
            where a.task.lesson.id in :lessonIds and a.student.id = :studentId
            """)
    List<TaskResult> findTaskResults(Collection<UUID> lessonIds, UUID studentId);

    interface TaskResult {
        UUID getTaskId();
        int getCorrectCount();
        int getTotalQuestions();
    }


    Optional<TestAttempt> findFirstByTaskAndStudent_IdOrderBySubmittedAtDesc(
            LessonTask task, UUID studentId
    );
    List<TestAttempt> findAllByTask_IdAndStudent_IdOrderBySubmittedAtDesc(UUID taskId, UUID studentId);
    List<TestAttempt> findAllByTask_Lesson_Module_Course_IdOrderBySubmittedAtDesc(UUID courseId);
    Optional<TestAttempt> findByIdAndTask_Lesson_Module_Course_Id(UUID id, UUID courseId);
}
