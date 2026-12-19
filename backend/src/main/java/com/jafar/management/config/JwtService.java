package com.jafar.management.config;

import com.jafar.management.model.AppUser;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Date;
import java.util.Optional;

/**
 * Issues and verifies the Bearer tokens used by the native mobile client. Strictly
 * additive to the website's existing session-cookie + CSRF auth, which this never
 * touches.
 */
@Component
public class JwtService {
    private final SecretKey key;
    private final long expirationMillis;

    public JwtService(@Value("${app.security.jwt-secret:}") String configuredSecret,
            @Value("${app.security.jwt-expiration-days:30}") long expirationDays) {
        // A random development key prevents a hardcoded signing secret, mirroring the
        // same fallback already used for app.security.remember-me-key. Set a stable
        // secret in production, or every restart invalidates every outstanding mobile
        // session.
        String secret;
        if (configuredSecret.isBlank()) {
            byte[] ephemeralKey = new byte[32];
            new SecureRandom().nextBytes(ephemeralKey);
            secret = Base64.getEncoder().encodeToString(ephemeralKey);
        } else {
            secret = configuredSecret;
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationMillis = Duration.ofDays(expirationDays).toMillis();
    }

    public record TokenClaims(String username, int tokenVersion) {}

    public String generateToken(AppUser user) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMillis);
        return Jwts.builder()
                .subject(user.getUsername())
                .claim("userId", user.getId())
                .claim("role", user.getRole().name())
                .claim("branchId", user.getBranchId())
                .claim("tv", user.getTokenVersion())
                .issuedAt(now)
                .expiration(expiry)
                .signWith(key)
                .compact();
    }

    /** Empty on any invalid, malformed, or expired token - never throws. */
    public Optional<TokenClaims> parseToken(String token) {
        try {
            Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
            Integer tokenVersion = claims.get("tv", Integer.class);
            return Optional.of(new TokenClaims(claims.getSubject(), tokenVersion == null ? 0 : tokenVersion));
        } catch (JwtException | IllegalArgumentException exception) {
            return Optional.empty();
        }
    }
}
