package com.loomis.lms.loomislmsbackend.repository;

import com.loomis.lms.loomislmsbackend.entity.CourseReview;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.rest.core.annotation.RepositoryRestResource;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.UUID;

@RepositoryRestResource(exported = false)
public interface CourseReviewRepository extends JpaRepository<CourseReview, UUID> {
    @Query("""
            select r.course.id as courseId, avg(r.rating) as average from CourseReview r
            where r.course.published = true group by r.course.id
            """)
    List<Rating> publishedRatings();

    interface Rating {
        UUID getCourseId();
        Double getAverage();
    }

    @EntityGraph(attributePaths = "student")
    List<CourseReview> findByCourse_IdOrderByUpdatedAtDesc(UUID courseId);

    @Modifying
    @Transactional
    @Query(value = """
            insert into course_reviews (id, course_id, student_id, rating, feedback, updated_at)
            values (:id, :courseId, :studentId, :rating, :feedback, current_timestamp)
            on conflict (course_id, student_id) do update
            set rating = excluded.rating, feedback = excluded.feedback, updated_at = excluded.updated_at
            """, nativeQuery = true)
    void saveReview(UUID id, UUID courseId, UUID studentId, int rating, String feedback);
}
