package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.LessonTask;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface LessonTaskRepository extends JpaRepository<LessonTask, UUID> {

    List<LessonTask> findAllByLesson_IdOrderByCreatedAtAscIdAsc(UUID lessonId);

    Optional<LessonTask> findByIdAndLesson_Id(UUID taskId, UUID lessonId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<LessonTask> findForUpdateByIdAndLesson_Id(UUID taskId, UUID lessonId);
}
