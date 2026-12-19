package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.WrittenAttempt;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface WrittenAttemptRepository extends JpaRepository<WrittenAttempt, UUID> {
    @EntityGraph(attributePaths = "student")
    List<WrittenAttempt> findAllByTask_IdOrderBySubmittedAtDesc(UUID taskId);

    @EntityGraph(attributePaths = "student")
    List<WrittenAttempt> findAllByTask_IdAndStudent_IdOrderBySubmittedAtDesc(UUID taskId, UUID studentId);

    List<WrittenAttempt> findAllByTask_Lesson_Module_Course_Id(UUID courseId);
    Optional<WrittenAttempt> findByIdAndTask_Id(UUID id, UUID taskId);
    Optional<WrittenAttempt> findByIdAndTask_Lesson_Module_Course_Id(UUID id, UUID courseId);

    @Query("""
            select distinct a.task.id as taskId, a.accepted as accepted from WrittenAttempt a
            where a.task.lesson.id in :lessonIds and a.student.id = :studentId and a.accepted is not null
            """)
    List<Outcome> findOutcomes(List<UUID> lessonIds, UUID studentId);

    interface Outcome {
        UUID getTaskId();
        Boolean getAccepted();
    }
}
