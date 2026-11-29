package com.gymio.auth.apple;

import com.gymio.auth.SocialDisplayNames;
import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.auth.security.JwtService;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.user.User;
import com.gymio.user.UserActivityService;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sign-in (and sign-up) with an Apple account, same rules as Google: found by Apple id, else
 * linked to an existing account with the same verified e-mail, else created with a random
 * password.
 *
 * <p>Apple only sends the user's name (from the app, not in the token) and e-mail on the very
 * first authorization, so they are saved right away. When the authorization code is sent and
 * the .p8 key is configured, it is exchanged for a refresh token, kept to revoke the
 * authorization when the account is deleted.
 */
@Service
public class AppleAuthService {

    private final AppleAuthProperties properties;
    private final AppleIdTokenVerifier verifier;
    private final AppleTokenClient tokenClient;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final UserActivityService userActivityService;

    public AppleAuthService(
            AppleAuthProperties properties,
            AppleIdTokenVerifier verifier,
            AppleTokenClient tokenClient,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            UserActivityService userActivityService) {
        this.properties = properties;
        this.verifier = verifier;
        this.tokenClient = tokenClient;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.userActivityService = userActivityService;
    }

    @Transactional
    public AuthResponse login(String idToken, String authorizationCode, String firstName, String lastName) {
        if (!properties.enabled()) {
            throw new BusinessRuleException("auth.apple-disabled", "Apple sign-in is not configured");
        }
        AppleIdentity identity = verifier
                .verify(idToken)
                .orElseThrow(() -> new BusinessRuleException("auth.apple-invalid", "Invalid Apple token"));

        User user = userRepository
                .findByAppleSubject(identity.subject())
                .orElseGet(() -> linkOrCreate(identity, firstName, lastName));

        if (user.getAppleRefreshToken() == null) {
            tokenClient.exchangeCodeForRefreshToken(authorizationCode).ifPresent(user::setAppleRefreshToken);
        }

        userActivityService.recordActivity(user.getId());
        return AuthResponse.of(
                jwtService.generateToken(user), jwtService.expirationSeconds(), UserSummaryResponse.from(user));
    }

    private User linkOrCreate(AppleIdentity identity, String firstName, String lastName) {
        if (identity.email() == null || identity.email().isBlank()) {
            // Apple only omits the e-mail after a first authorization, which already created the account.
            throw new BusinessRuleException("auth.apple-invalid", "Apple account without e-mail");
        }
        String email = identity.email().trim().toLowerCase(Locale.ROOT);

        Optional<User> existing = userRepository.findByEmail(email);
        if (existing.isPresent()) {
            if (!identity.emailVerified()) {
                // Linking on an unverified address would let anyone take over that account.
                throw new BusinessRuleException("auth.email-already-used", "This email is already registered");
            }
            User user = existing.get();
            user.setAppleSubject(identity.subject());
            if (user.getEmailVerifiedAt() == null) {
                user.setEmailVerifiedAt(Instant.now());
            }
            return user;
        }

        User user = new User();
        user.setEmail(email);
        user.setAppleSubject(identity.subject());
        user.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
        user.setFirstName(SocialDisplayNames.truncate(blankToNull(firstName), 100));
        user.setLastName(SocialDisplayNames.truncate(blankToNull(lastName), 100));
        user.setDisplayName(SocialDisplayNames.unique(firstName, email, userRepository));
        if (identity.emailVerified()) {
            user.setEmailVerifiedAt(Instant.now());
        }
        return userRepository.saveAndFlush(user);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
