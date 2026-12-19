package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.TaskCommentImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface TaskCommentImageRepository extends JpaRepository<TaskCommentImage, UUID> {
    @Query("""
            select i.id as id, i.comment.id as commentId from TaskCommentImage i
            where (i.comment.task.id = :targetId or i.comment.lesson.id = :targetId)
              and (:teacher = true or i.comment.privateRecipient is null or i.comment.privateRecipient = :userId)
            order by i.id
            """)
    List<ImageReference> findVisibleReferences(UUID targetId, UUID userId, boolean teacher);

    @Query("""
            select i from TaskCommentImage i where i.id = :id
            and (i.comment.task.id = :targetId or i.comment.lesson.id = :targetId)
            """)
    Optional<TaskCommentImage> findInDiscussion(UUID id, UUID targetId);

    interface ImageReference {
        UUID getId();
        UUID getCommentId();
    }
}
