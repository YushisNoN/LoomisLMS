package com.loomis.lms.loomislmsbackend.config;

import com.loomis.lms.loomislmsbackend.services.JwtService;
import com.loomis.lms.loomislmsbackend.entity.UserRole;
import com.loomis.lms.loomislmsbackend.repository.UserRepository;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    @Autowired
    private JwtService jwtService;
    @Autowired
    private UserRepository users;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String header = request.getHeader("Authorization");

        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7);
            try {
                var claims = jwtService.extractClaims(token);
                UUID userId = UUID.fromString(claims.getSubject());
                Integer version = claims.get("sessionVersion", Integer.class);
                users.findById(userId).filter(user -> !user.isAccessBlocked()
                        && user.getSessionVersion() == (version == null ? 0 : version)).ifPresent(user -> {
                    var role = new SimpleGrantedAuthority("ROLE_" + user.getRole());
                    var authorities = user.getRole() == UserRole.ADMIN
                            ? List.of(role, new SimpleGrantedAuthority("ROLE_TEACHER")) : List.of(role);
                    var authentication = new UsernamePasswordAuthenticationToken(userId.toString(), null, authorities);
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                });

            } catch (Exception exception) {
                SecurityContextHolder.clearContext();
            }
        }
        filterChain.doFilter(request, response);
    }
}
