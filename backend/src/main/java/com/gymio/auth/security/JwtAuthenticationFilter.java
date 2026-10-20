package com.gymio.auth.security;

import com.gymio.common.enums.UserRole;
import com.gymio.user.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Populates the security context from a {@code Authorization: Bearer <jwt>} header, if present and valid.
 *
 * <p>The role comes from the token, except that an ADMIN claim is always re-checked against the
 * database: tokens live 90 days, so a demoted admin must lose access immediately, not at expiry.
 * A USER claim is trusted as is (least privilege, no extra query for regular users); a newly
 * promoted admin gets the ADMIN role at their next login.
 */
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;
    private final UserRepository userRepository;

    public JwtAuthenticationFilter(JwtService jwtService, UserRepository userRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request, @NonNull HttpServletResponse response, @NonNull FilterChain filterChain)
            throws ServletException, IOException {
        String header = request.getHeader("Authorization");

        if (header != null && header.startsWith(BEARER_PREFIX)) {
            String token = header.substring(BEARER_PREFIX.length());
            Optional<AuthenticatedUser> parsed = jwtService.parse(token);

            if (parsed.isPresent() && SecurityContextHolder.getContext().getAuthentication() == null) {
                AuthenticatedUser principal = withEffectiveRole(parsed.get());
                var authToken = new UsernamePasswordAuthenticationToken(principal, null, authoritiesFor(principal));
                SecurityContextHolder.getContext().setAuthentication(authToken);
            }
        }

        filterChain.doFilter(request, response);
    }

    private AuthenticatedUser withEffectiveRole(AuthenticatedUser fromToken) {
        if (fromToken.role() != UserRole.ADMIN) {
            return fromToken;
        }
        UserRole current = userRepository.findRoleById(fromToken.id()).orElse(UserRole.USER);
        return current == UserRole.ADMIN
                ? fromToken
                : new AuthenticatedUser(fromToken.id(), fromToken.email(), UserRole.USER);
    }

    /** An ADMIN also holds ROLE_USER, so every endpoint open to users stays open to admins. */
    static List<SimpleGrantedAuthority> authoritiesFor(AuthenticatedUser user) {
        if (user.role() == UserRole.ADMIN) {
            return List.of(
                    new SimpleGrantedAuthority(UserRole.USER.authority()),
                    new SimpleGrantedAuthority(UserRole.ADMIN.authority()));
        }
        return List.of(new SimpleGrantedAuthority(UserRole.USER.authority()));
    }
}
