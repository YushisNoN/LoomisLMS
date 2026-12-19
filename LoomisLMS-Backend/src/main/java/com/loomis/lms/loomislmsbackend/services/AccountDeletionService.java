package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.UserRole;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;
import jakarta.persistence.EntityManager;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Service
public class AccountDeletionService {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final EntityManager entities;

    public AccountDeletionService(UserRepository users, PasswordEncoder passwords, EntityManager entities) {
        this.users = users;
        this.passwords = passwords;
        this.entities = entities;
    }

    @Transactional
    public void delete(UUID userId, String password) {
        var admins = users.lockRole(UserRole.ADMIN);
        var user = users.findById(userId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Аккаунт не найден"));
        if (!passwords.matches(password, user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Неверный пароль");
        }
        if (user.getRole() == UserRole.ADMIN && admins.stream()
                .noneMatch(other -> !other.getId().equals(userId) && !other.isAccessBlocked())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "В системе должен остаться активный администратор");
        }

        change("delete from CourseEnrollment e where e.student.id = :id", userId);
        change("delete from CodingSubmission s where s.student.id = :id", userId);
        change("delete from TestAttempt a where a.student.id = :id", userId);
        change("delete from WrittenAttempt a where a.student.id = :id", userId);
        change("delete from LessonActivity a where a.student.id = :id", userId);
        change("delete from CourseReview r where r.student.id = :id", userId);
        change("""
                delete from TaskCommentImage i where i.comment.id in
                    (select c.id from TaskComment c where c.author.id = :id)
                """, userId);
        change("update TaskComment c set c.markdown = 'Комментарий удалён' where c.author.id = :id", userId);

        // An anonymous, disabled identity preserves published courses and the replies of other users.
        user.setEmail("deleted-" + userId + "@invalid.example");
        user.setFirstName("Удалённый");
        user.setLastName("пользователь");
        user.setPasswordHash(passwords.encode(UUID.randomUUID().toString()));
        user.setRole(UserRole.STUDENT);
        user.setBlocked(true);
        user.setBlockedUntil(null);
        user.setCommentsRestricted(true);
    }

    private void change(String query, UUID userId) {
        entities.createQuery(query).setParameter("id", userId).executeUpdate();
    }
}
