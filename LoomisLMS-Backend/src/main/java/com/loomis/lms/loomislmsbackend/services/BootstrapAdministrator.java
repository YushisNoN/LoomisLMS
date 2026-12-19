package com.loomis.lms.loomislmsbackend.services;

import com.loomis.lms.loomislmsbackend.entity.UserRole;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class BootstrapAdministrator implements ApplicationRunner {
    private final UserRepository users;
    private final String email;

    public BootstrapAdministrator(UserRepository users, @Value("${LOOMIS_BOOTSTRAP_ADMIN_EMAIL:}") String email) {
        this.users = users;
        this.email = email.strip();
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (email.isEmpty() || users.existsByRole(UserRole.ADMIN)) return;
        var user = users.findByEmail(email).orElseThrow(() ->
                new IllegalStateException("LOOMIS_BOOTSTRAP_ADMIN_EMAIL должен указывать на существующий аккаунт"));
        if (user.isAccessBlocked()) throw new IllegalStateException("Первый администратор не должен быть заблокирован");
        user.setRole(UserRole.ADMIN);
    }
}
