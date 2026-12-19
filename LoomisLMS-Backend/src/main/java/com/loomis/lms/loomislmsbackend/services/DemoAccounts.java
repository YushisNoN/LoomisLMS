package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.User;
import com.loomis.lms.loomislmsbackend.entity.UserRole;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "loomis.demo.accounts-enabled", havingValue = "true")
public class DemoAccounts implements ApplicationRunner {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final String teacherPassword;
    private final String studentPassword;

    public DemoAccounts(UserRepository users, PasswordEncoder passwords,
                        @Value("${LOOMIS_DEMO_TEACHER_PASSWORD}") String teacherPassword,
                        @Value("${LOOMIS_DEMO_STUDENT_PASSWORD}") String studentPassword) {
        this.users = users;
        this.passwords = passwords;
        this.teacherPassword = teacherPassword;
        this.studentPassword = studentPassword;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        create("teacher@loomis.test", "Преподаватель", teacherPassword, UserRole.TEACHER);
        create("student@loomis.test", "Студент", studentPassword, UserRole.STUDENT);
    }

    private void create(String email, String name, String password, UserRole role) {
        if (users.existsByEmail(email)) return;
        var user = new User();
        user.setEmail(email);
        user.setFirstName(name);
        user.setLastName("Демо");
        user.setPasswordHash(passwords.encode(password));
        user.setRole(role);
        users.save(user);
    }
}
