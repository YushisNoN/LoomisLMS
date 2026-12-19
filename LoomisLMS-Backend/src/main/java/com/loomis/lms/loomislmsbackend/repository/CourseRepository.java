package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.Course;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
@RepositoryRestResource(exported = false)
public interface CourseRepository extends JpaRepository<Course, UUID> {
    @Query("""
            select c from Course c where c.id = :id and ((c.teacher.id = :actorId
            and c.teacher.role = com.loomis.lms.loomislmsbackend.entity.UserRole.TEACHER) or exists
            (select u.id from User u where u.id = :actorId and u.role = com.loomis.lms.loomislmsbackend.entity.UserRole.ADMIN))
            """)
    Optional<Course> findManageableById(UUID id, UUID actorId);

    List<Course> findAllByPublishedTrue();
    List<Course> findAllByTeacher_IdOrderByCreatedAtDesc(UUID teacherId);
    Optional<Course> findByIdAndTeacher_Id(UUID id, UUID teacherId);
    Optional<Course> findByIdAndPublishedTrue(UUID id);
    List<Course> findAllByPrivateCourseTrueAndAccessCodeKeyIsNull();
}
