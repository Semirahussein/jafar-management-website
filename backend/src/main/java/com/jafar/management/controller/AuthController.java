package com.jafar.management.controller;

import com.jafar.management.config.JwtService;
import com.jafar.management.dto.enums.UserRole;
import com.jafar.management.model.AppUser;
import com.jafar.management.repository.AppUserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.authentication.rememberme.TokenBasedRememberMeServices;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.List;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository contextRepository;
    private final TokenBasedRememberMeServices rememberMeServices;
    private final CsrfTokenRepository csrfTokenRepository;
    private final JwtService jwtService;
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public AuthController(AuthenticationManager authenticationManager, SecurityContextRepository contextRepository,
                          TokenBasedRememberMeServices rememberMeServices, CsrfTokenRepository csrfTokenRepository,
                          JwtService jwtService, AppUserRepository users, PasswordEncoder passwordEncoder) {
        this.authenticationManager = authenticationManager;
        this.contextRepository = contextRepository;
        this.rememberMeServices = rememberMeServices;
        this.csrfTokenRepository = csrfTokenRepository;
        this.jwtService = jwtService;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    public record LoginRequest(@NotBlank String username, @NotBlank String password, boolean rememberMe) {}
    public record SessionUser(Long id, String username, UserRole role, Long branchId, List<Long> branchIds) {
        static SessionUser from(AppUser user) {
            return new SessionUser(user.getId(), user.getUsername(), user.getRole(), user.getBranchId(),
                    user.getBranchIds().stream().sorted().toList());
        }
    }
    public record MobileLoginResponse(String token, SessionUser user) {}
    public record ChangePasswordRequest(@NotBlank String currentPassword,
            @NotBlank @Size(min = 12, max = 100) String newPassword,
            @NotBlank String confirmPassword) {}

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken());
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request,
                                   jakarta.servlet.http.HttpServletRequest servletRequest,
                                   jakarta.servlet.http.HttpServletResponse servletResponse) {
        try {
            Authentication authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(request.username().trim(), request.password()));
            if (servletRequest.getSession(false) != null) servletRequest.changeSessionId();

            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(authentication);
            SecurityContextHolder.setContext(context);
            contextRepository.saveContext(context, servletRequest, servletResponse);
            if (request.rememberMe()) rememberMeServices.onLoginSuccess(servletRequest, servletResponse, authentication);
            else rememberMeServices.loginFail(servletRequest, servletResponse);

            return ResponseEntity.ok(SessionUser.from((AppUser) authentication.getPrincipal()));
        } catch (AuthenticationServiceException exception) {
            SecurityContextHolder.clearContext();
            rememberMeServices.loginFail(servletRequest, servletResponse);
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("message", "Authentication is temporarily unavailable. Try again shortly."));
        } catch (DisabledException exception) {
            SecurityContextHolder.clearContext();
            rememberMeServices.loginFail(servletRequest, servletResponse);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "This account is inactive. Contact an administrator."));
        } catch (AuthenticationException exception) {
            SecurityContextHolder.clearContext();
            rememberMeServices.loginFail(servletRequest, servletResponse);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "The username or password is incorrect."));
        }
    }

    // No session rotation, no contextRepository.saveContext, no remember-me calls -
    // a stateless sibling of /login for the native mobile client. GET /auth/me and
    // every existing @PreAuthorize check are reused as-is for mobile requests, since
    // JwtAuthenticationFilter sets the same AppUser principal the session path does.
    @PostMapping("/mobile-login")
    public ResponseEntity<?> mobileLogin(@Valid @RequestBody LoginRequest request) {
        try {
            Authentication authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(request.username().trim(), request.password()));
            AppUser user = (AppUser) authentication.getPrincipal();
            String token = jwtService.generateToken(user);
            return ResponseEntity.ok(new MobileLoginResponse(token, SessionUser.from(user)));
        } catch (AuthenticationServiceException exception) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("message", "Authentication is temporarily unavailable. Try again shortly."));
        } catch (DisabledException exception) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "This account is inactive. Contact an administrator."));
        } catch (AuthenticationException exception) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "The username or password is incorrect."));
        }
    }

    // Self-service password change, shared by the website (session cookie) and the
    // mobile app (Bearer token) - operates only on the authenticated caller's own
    // account (authentication.getPrincipal()), never a body-supplied id, so a user
    // changing someone else's password isn't a case that can even arise here.
    // Wrong current password / mismatched confirmation are 400s, not 401s: both
    // clients treat any 401 as "fully logged out" and would otherwise force-sign-out
    // a user who simply mistyped their current password.
    @PutMapping("/change-password")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody ChangePasswordRequest request,
            Authentication authentication) {
        AppUser user = (AppUser) authentication.getPrincipal();
        if (!passwordEncoder.matches(request.currentPassword(), user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect.");
        }
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New password and confirmation do not match.");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        // Every mobile JWT issued before this point carries the old tokenVersion and
        // is rejected by JwtAuthenticationFilter on its next use - only for this user.
        user.setTokenVersion(user.getTokenVersion() + 1);
        users.save(user);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public SessionUser currentUser(Authentication authentication) {
        return SessionUser.from((AppUser) authentication.getPrincipal());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(Authentication authentication,
                                       jakarta.servlet.http.HttpServletRequest request,
                                       jakarta.servlet.http.HttpServletResponse response) {
        rememberMeServices.logout(request, response, authentication);
        new SecurityContextLogoutHandler().logout(request, response, authentication);
        csrfTokenRepository.saveToken(null, request, response);
        return ResponseEntity.noContent().build();
    }
}
