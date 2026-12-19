package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.CourseEnrollment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;

import java.util.List;
import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface CourseEnrollmentRepository extends JpaRepository<CourseEnrollment, UUID> {

    boolean existsByCourse_IdAndStudent_Id(UUID courseId, UUID studentId);

    @Modifying
    @Query("delete from CourseEnrollment e where e.course.id = :courseId and e.student.id = :studentId")
    void unenroll(UUID courseId, UUID studentId);

    @Modifying
    @Query("delete from CourseEnrollment e where e.course.id = :courseId")
    void removeForCourse(UUID courseId);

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

    List<CourseEnrollment> findAllByStudent_Id(UUID studentId);

    @Query("""
            SELECT e.course.id
            FROM CourseEnrollment e
            WHERE e.student.id = :studentId
        """)
    List<UUID> findEnrolledCourseIds(@Param("studentId") UUID studentId);
    List<CourseEnrollment> findAllByCourse_Id(UUID courseId);


}
