package com.gymio.auth.google;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.auth.security.JwtService;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.user.User;
import com.gymio.user.UserActivityService;
import com.gymio.user.UserRepository;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * KAN-30. Sign-in (and sign-up) with a Google account. The account is found by its Google id,
 * else linked to an existing account with the same e-mail when Google says that address is
 * verified, else created. A Google-created account has a random password: the user can set one
 * later with "mot de passe oublié".
 */
@Service
public class GoogleAuthService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int DISPLAY_NAME_MAX = 20;

    private final GoogleAuthProperties properties;
    private final GoogleIdTokenVerifier verifier;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final UserActivityService userActivityService;

    public GoogleAuthService(
            GoogleAuthProperties properties,
            GoogleIdTokenVerifier verifier,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            UserActivityService userActivityService) {
        this.properties = properties;
        this.verifier = verifier;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.userActivityService = userActivityService;
    }

    /** Public client id for the web button, null when Google sign-in is off. */
    public String clientId() {
        return properties.enabled() ? properties.clientId() : null;
    }

    @Transactional
    public AuthResponse login(String idToken) {
        if (!properties.enabled()) {
            throw new BusinessRuleException("auth.google-disabled", "Google sign-in is not configured");
        }
        GoogleIdentity identity = verifier
                .verify(idToken)
                .orElseThrow(() -> new BusinessRuleException("auth.google-invalid", "Invalid Google token"));
        if (identity.email() == null || identity.email().isBlank()) {
            throw new BusinessRuleException("auth.google-invalid", "Google account without e-mail");
        }
        String email = identity.email().trim().toLowerCase(Locale.ROOT);

        User user = userRepository
                .findByGoogleSubject(identity.subject())
                .orElseGet(() -> linkOrCreate(identity, email));

        userActivityService.recordActivity(user.getId());
        return AuthResponse.of(
                jwtService.generateToken(user), jwtService.expirationSeconds(), UserSummaryResponse.from(user));
    }

    private User linkOrCreate(GoogleIdentity identity, String email) {
        Optional<User> existing = userRepository.findByEmail(email);
        if (existing.isPresent()) {
            if (!identity.emailVerified()) {
                // Linking on an unverified address would let anyone take over that account.
                throw new BusinessRuleException("auth.email-already-used", "This email is already registered");
            }
            User user = existing.get();
            user.setGoogleSubject(identity.subject());
            if (user.getEmailVerifiedAt() == null) {
                user.setEmailVerifiedAt(Instant.now());
            }
            return user;
        }

        User user = new User();
        user.setEmail(email);
        user.setGoogleSubject(identity.subject());
        user.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
        user.setFirstName(truncate(identity.givenName(), 100));
        user.setLastName(truncate(identity.familyName(), 100));
        user.setDisplayName(uniqueDisplayName(identity.givenName(), email));
        if (identity.emailVerified()) {
            user.setEmailVerifiedAt(Instant.now());
        }
        return userRepository.saveAndFlush(user);
    }

    /** "Alexis" or the e-mail local part, cleaned; a 4-digit suffix when the name is taken. */
    String uniqueDisplayName(String givenName, String email) {
        String source = givenName != null && !givenName.isBlank() ? givenName : email.substring(0, email.indexOf('@'));
        String base = source.replaceAll("[^A-Za-z0-9_]", "");
        if (base.length() < 3) {
            base = "athlete";
        }
        base = truncate(base, DISPLAY_NAME_MAX - 5);
        if (!userRepository.existsByDisplayNameIgnoreCase(base)) {
            return base;
        }
        for (int attempt = 0; attempt < 20; attempt++) {
            String candidate = base + "_" + (1000 + RANDOM.nextInt(9000));
            if (!userRepository.existsByDisplayNameIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return base + "_" + UUID.randomUUID().toString().substring(0, 8);
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }
}
