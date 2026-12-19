package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.TaskComment;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface TaskCommentRepository extends JpaRepository<TaskComment, UUID> {
    @EntityGraph(attributePaths = "author")
    @Query("""
            select c from TaskComment c where (c.task.id = :targetId or c.lesson.id = :targetId)
              and (:teacher = true or c.privateRecipient is null or c.privateRecipient = :userId)
            order by c.createdAt, c.id
            """)
    List<TaskComment> findVisible(UUID targetId, UUID userId, boolean teacher);

    @Query("""
            select c from TaskComment c where c.id = :id and (c.task.id = :targetId or c.lesson.id = :targetId)
            """)
    Optional<TaskComment> findInDiscussion(UUID id, UUID targetId);
}
