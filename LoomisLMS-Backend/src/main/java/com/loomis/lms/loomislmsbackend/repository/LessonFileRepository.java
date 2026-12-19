package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.LessonFile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import jakarta.persistence.LockModeType;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface LessonFileRepository extends JpaRepository<LessonFile, UUID> {

    Optional<LessonFile> findByIdAndLesson_Id(UUID id, UUID lessonId);

    List<LessonFile> findAllByLesson_Id(UUID lessonId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<LessonFile> findAllByLesson_IdIn(List<UUID> lessonIds);

    Optional<LessonFile> findByIdAndLesson_Module_Course_Id(UUID id, UUID courseId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select f from LessonFile f where f.id = :id")
    Optional<LessonFile> lockForImport(UUID id);

    @Query("""
            select f.id from LessonFile f
            where f.s3ObjectKey is null and (:s3Enabled = true or f.storedInDatabase = false)
            order by f.uploadedAt, f.id
            """)
    List<UUID> findLegacyFileIds(boolean s3Enabled);
}
