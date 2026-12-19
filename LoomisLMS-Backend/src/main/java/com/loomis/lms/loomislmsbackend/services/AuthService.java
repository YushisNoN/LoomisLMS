package com.loomis.lms.loomislmsbackend.services;
import com.loomis.lms.loomislmsbackend.dto.CurrentUserResponse;
import com.loomis.lms.loomislmsbackend.dto.LoginRequest;
import com.loomis.lms.loomislmsbackend.dto.LoginResponse;
import com.loomis.lms.loomislmsbackend.dto.RegisterRequest;
import com.loomis.lms.loomislmsbackend.entity.User;
import com.loomis.lms.loomislmsbackend.exception.EmailAlreadyExistsException;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class AuthService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private RefreshTokenService refreshTokenService;

    public LoginResponse register(RegisterRequest registerRequest) {
        if (userRepository.existsByEmail(registerRequest.email())) {
            throw new EmailAlreadyExistsException(
                    "User with this email already exists"
            );
        }

        User user = new User();
        user.setFirstName(registerRequest.firstName());
        user.setLastName(registerRequest.lastName());
        user.setEmail(registerRequest.email());
        user.setPasswordHash(passwordEncoder.encode(registerRequest.password()));

        User savedUser = userRepository.save(user);

        String token = jwtService.generateToken(savedUser);
        String refreshToken = refreshTokenService.createRefreshToken(savedUser.getId(), savedUser.getSessionVersion());

        return new LoginResponse(token, refreshToken, "Bearer");
    }

    public LoginResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(request.email())
                .orElseThrow(() ->
                        new BadCredentialsException("Invalid email or password")
                );

        if (user.isAccessBlocked() || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid email or password");
        }

        String token = jwtService.generateToken(user);
        String refreshToken = refreshTokenService.createRefreshToken(user.getId(), user.getSessionVersion());

        return new LoginResponse(token, refreshToken, "Bearer");
    }

    public CurrentUserResponse getCurrentUser(String userId) {
        User user = userRepository.findById(UUID.fromString(userId))
                .filter(account -> !account.isAccessBlocked())
                .orElseThrow(() -> new RuntimeException("User not found"));

        return CurrentUserResponse.from(user);
    }

    public LoginResponse refresh(String refreshToken) {
        var session = refreshTokenService.consume(refreshToken);

        if (session == null) {
            throw new BadCredentialsException("Invalid refresh token");
        }

        User user = userRepository.findById(session.userId())
                .filter(account -> !account.isAccessBlocked() && account.getSessionVersion() == session.version())
                .orElseThrow(() ->
                        new BadCredentialsException("User not found")
                );

        String newAccessToken = jwtService.generateToken(user);

        String newRefreshToken = refreshTokenService.createRefreshToken(user.getId(), user.getSessionVersion());

        return new LoginResponse(
                newAccessToken,
                newRefreshToken,
                "Bearer"
        );
    }

    public void logout(String refreshToken) {
        refreshTokenService.deleteRefreshToken(refreshToken);
    }
}
