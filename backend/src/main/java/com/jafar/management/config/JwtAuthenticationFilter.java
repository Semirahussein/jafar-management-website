package com.jafar.management.config;

import com.jafar.management.model.AppUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

/**
 * Populates the SecurityContext from an "Authorization: Bearer <token>" header, for the
 * native mobile client only. A request with no such header passes through completely
 * untouched - the existing session-cookie auth is unaffected. Never persists into an
 * HTTP session (no contextRepository.saveContext call here), so JWT requests stay
 * stateless; no JSESSIONID is ever minted for them.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;
    private final UserDetailsService userDetailsService;

    public JwtAuthenticationFilter(JwtService jwtService, UserDetailsService userDetailsService) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            filterChain.doFilter(request, response);
            return;
        }

        Optional<JwtService.TokenClaims> claims = jwtService.parseToken(header.substring(BEARER_PREFIX.length()));
        if (claims.isPresent()) {
            try {
                AppUser user = (AppUser) userDetailsService.loadUserByUsername(claims.get().username());
                // isEnabled(): the session path gets this check for free via
                // DaoAuthenticationProvider on every login; the JWT path bypasses that,
                // so a deactivated staff member's outstanding token must be rejected
                // explicitly here, or it would keep working until natural expiry.
                // tokenVersion: bumped on every password change, so a token issued
                // before the change carries a now-stale value and is rejected too.
                if (user.isEnabled() && user.getTokenVersion() == claims.get().tokenVersion()) {
                    SecurityContext context = SecurityContextHolder.createEmptyContext();
                    context.setAuthentication(
                            UsernamePasswordAuthenticationToken.authenticated(user, null, user.getAuthorities()));
                    SecurityContextHolder.setContext(context);
                }
            } catch (UsernameNotFoundException exception) {
                // Token's subject no longer exists (e.g. account deleted) - fall through
                // to the normal anyRequest().authenticated() 401, same as a missing token.
            }
        }
        filterChain.doFilter(request, response);
    }
}
