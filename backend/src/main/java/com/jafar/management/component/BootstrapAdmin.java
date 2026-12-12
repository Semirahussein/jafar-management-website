package com.jafar.management.component;

import com.jafar.management.repository.AppUserRepository;
import com.jafar.management.dto.enums.UserRole;
import com.jafar.management.model.AppUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.Set;

@Component
public class BootstrapAdmin implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(BootstrapAdmin.class);
    // Not an exhaustive blocklist - just the obvious defaults most likely to be
    // left in place by accident, so a deployer gets a loud warning instead of
    // silently shipping a guessable administrator password.
    private static final Set<String> KNOWN_WEAK_PASSWORDS = Set.of(
            "admin", "admin123", "password", "password123", "123456", "changeme");

    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final String username;
    private final String password;
    private final String email;

    public BootstrapAdmin(AppUserRepository users, PasswordEncoder passwordEncoder,
                          @Value("${app.bootstrap-admin.username:}") String username,
                          @Value("${app.bootstrap-admin.password:}") String password,
                          @Value("${app.bootstrap-admin.email:}") String email) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.username = username;
        this.password = password;
        this.email = email;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!StringUtils.hasText(username) || !StringUtils.hasText(password)) {
            log.warn("[BootstrapAdmin] No bootstrap admin credentials configured in properties/environment.");
            return;
        }
        String cleanUsername = username.trim();
        String cleanPassword = password.trim();
        String cleanEmail = StringUtils.hasText(email) ? email.trim() : cleanUsername + "@jafar.local";

        if (KNOWN_WEAK_PASSWORDS.contains(cleanPassword.toLowerCase())) {
            log.warn("[BootstrapAdmin] app.bootstrap-admin.password is set to a well-known default value. "
                    + "This is fine for local development, but set a unique, strong password before any "
                    + "production deployment.");
        }

        log.info("[BootstrapAdmin] Initializing bootstrap admin user: '{}'", cleanUsername);

        users.findByUsername(" " + cleanUsername).ifPresent(oldUser -> {
            log.info("[BootstrapAdmin] Removing malformed user with leading space: '{}'", oldUser.getUsername());
            users.delete(oldUser);
            users.flush();
        });

        users.findByUsername(cleanUsername).ifPresentOrElse(
            existing -> {
                existing.setPasswordHash(passwordEncoder.encode(cleanPassword));
                existing.setActive(true);
                existing.setRole(UserRole.ADMINISTRATOR);
                if (!StringUtils.hasText(existing.getEmail())) existing.setEmail(cleanEmail);
                users.save(existing);
                log.info("[BootstrapAdmin] Updated and synchronized credentials for admin user '{}'", cleanUsername);
            },
            () -> {
                AppUser admin = new AppUser(cleanUsername, passwordEncoder.encode(cleanPassword), UserRole.ADMINISTRATOR, null);
                admin.setEmail(cleanEmail);
                AppUser created = users.save(admin);
                log.info("[BootstrapAdmin] Created new bootstrap admin user '{}' (id: {})", cleanUsername, created.getId());
            }
        );

        if (log.isDebugEnabled()) {
            log.debug("[BootstrapAdmin] Currently registered users in database:");
            for (AppUser u : users.findAll()) {
                log.debug(" - User ID: {}, Username: '{}', Role: {}, Active: {}", u.getId(), u.getUsername(), u.getRole(), u.isActive());
            }
        }
    }
}
