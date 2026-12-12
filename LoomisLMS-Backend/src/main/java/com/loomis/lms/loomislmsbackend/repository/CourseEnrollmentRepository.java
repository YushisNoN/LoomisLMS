package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.CourseEnrollment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface CourseEnrollmentRepository extends JpaRepository<CourseEnrollment, UUID> {

    boolean existsByCourse_IdAndStudent_Id(UUID courseId, UUID studentId);

    @Modifying
    @Query(value = """
            INSERT INTO course_enrollments (id, course_id, student_id)
            VALUES (:id, :courseId, :studentId)
            ON CONFLICT (course_id, student_id) DO NOTHING
            """, nativeQuery = true)
    void enroll(
            @Param("id") UUID id,
            @Param("courseId") UUID courseId,
            @Param("studentId") UUID studentId
    );
}
