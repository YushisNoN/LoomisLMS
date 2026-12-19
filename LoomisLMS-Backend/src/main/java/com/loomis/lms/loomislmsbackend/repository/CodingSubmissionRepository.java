package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.CodingSubmission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CodingSubmissionRepository extends JpaRepository<CodingSubmission, UUID> {
    @Query("""
            select distinct s.task.id as taskId, upper(s.status) as status
            from CodingSubmission s
            where s.task.lesson.id in :lessonIds and s.student.id = :studentId
            """)
    List<TaskVerdict> findTaskVerdicts(Collection<UUID> lessonIds, UUID studentId);

    interface TaskVerdict {
        UUID getTaskId();
        String getStatus();
    }

    @Query("""
            select s.id as id, s.runId as runId, s.task.ejudgeContestId as contestId, s.status as status
            from CodingSubmission s
            where s.task.lesson.module.course.id = :courseId and s.student.id = :studentId
                and upper(s.status) in :statuses and s.task.ejudgeContestId is not null
            """)
    List<RunToSync> findCourseRunsToSync(UUID courseId, UUID studentId, Collection<String> statuses);

    @Query("""
            select s.id as id, s.runId as runId, s.task.ejudgeContestId as contestId, s.status as status
            from CodingSubmission s
            where s.task.lesson.id = :lessonId and s.student.id = :studentId
                and upper(s.status) in :statuses and s.task.ejudgeContestId is not null
            """)
    List<RunToSync> findLessonRunsToSync(UUID lessonId, UUID studentId, Collection<String> statuses);

    interface RunToSync {
        UUID getId();
        int getRunId();
        int getContestId();
        String getStatus();
    }

    @Modifying
    @Transactional
    @Query("""
            update CodingSubmission s set s.status = :status, s.statusDetails = :details
            where s.id = :id and s.status = :previousStatus
            """)
    int updateSyncedVerdict(UUID id, String previousStatus, String status, String details);

    List<CodingSubmission> findAllByTask_IdAndStudent_IdOrderBySubmittedAtDesc(UUID taskId, UUID studentId);
    long countByTask_IdAndStudent_Id(UUID taskId, UUID studentId);
    List<CodingSubmission> findAllByTask_Lesson_Module_Course_IdOrderBySubmittedAtDesc(UUID courseId);
    Optional<CodingSubmission> findByIdAndTask_Lesson_Module_Course_Id(UUID id, UUID courseId);
}
