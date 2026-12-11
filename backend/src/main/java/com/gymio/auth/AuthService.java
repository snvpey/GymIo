package com.gymio.auth;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.AvailabilityResponse;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.auth.exception.InvalidCredentialsException;
import com.gymio.auth.security.JwtService;
import com.gymio.auth.verification.AccountVerificationService;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.privacy.ConsentTypes;
import com.gymio.privacy.PrivacyService;
import com.gymio.user.User;
import com.gymio.user.UserActivityService;
import com.gymio.user.UserRepository;
import com.gymio.user.UserService;
import com.gymio.user.dto.BodyMeasurementRequest;
import java.time.Instant;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final UserService userService;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final PrivacyService privacyService;
    private final UserActivityService userActivityService;
    private final AccountVerificationService accountVerificationService;

    public AuthService(
            UserRepository userRepository,
            UserService userService,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            PrivacyService privacyService,
            UserActivityService userActivityService,
            AccountVerificationService accountVerificationService) {
        this.userRepository = userRepository;
        this.userService = userService;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.privacyService = privacyService;
        this.userActivityService = userActivityService;
        this.accountVerificationService = accountVerificationService;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        boolean hasBodyData = request.weightKg() != null || request.heightCm() != null;
        if (hasBodyData && !Boolean.TRUE.equals(request.bodyDataConsent())) {
            throw new BusinessRuleException(
                    ConsentTypes.BODY_DATA_CONSENT_REQUIRED_ERROR, "Body data consent (BODY_DATA) is required");
        }

        if (userRepository.findByEmail(normalizedEmail).isPresent()) {
            throw new BusinessRuleException("auth.email-already-used", "This email is already registered");
        }
        if (userRepository.existsByDisplayNameIgnoreCase(request.displayName())) {
            throw new BusinessRuleException("auth.username-already-used", "This pseudo is already taken");
        }

        User user = new User();
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setDisplayName(request.displayName());
        user.setFirstName(request.firstName());
        user.setLastName(request.lastName());
        user.setSex(request.sex());
        user.setBirthDate(request.birthDate());
        user.setDeclaredLevel(request.declaredLevel());
        user.setPhoneNumber(request.phoneNumber());
        // The legacy e-mail sign-up collects the whole profile up front.
        user.setProfileCompletedAt(Instant.now());
        try {
            user = userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw new BusinessRuleException("auth.username-already-used", "This pseudo is already taken");
        }

        if (Boolean.TRUE.equals(request.bodyDataConsent())) {
            privacyService.updateConsent(user.getId(), ConsentTypes.BODY_DATA, true);
        }
        if (hasBodyData) {
            userService.recordBodyMeasurement(
                    user.getId(), new BodyMeasurementRequest(request.weightKg(), request.heightCm(), null, null, null));
        }

        // The account works right away; the link only confirms the address (sent after commit).
        accountVerificationService.sendEmailVerification(user);
        return issueAuthResponse(user);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        User user = userRepository
                .findByEmail(normalizeEmail(request.identifier()))
                .or(() -> userRepository.findByDisplayNameIgnoreCase(request.identifier()))
                .orElseThrow(InvalidCredentialsException::new);

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new InvalidCredentialsException();
        }

        userActivityService.recordActivity(user.getId());
        return issueAuthResponse(user);
    }

    @Transactional(readOnly = true)
    public AvailabilityResponse checkEmailAvailability(String email) {
        return new AvailabilityResponse(!userRepository.existsByEmail(normalizeEmail(email)));
    }

    @Transactional(readOnly = true)
    public AvailabilityResponse checkDisplayNameAvailability(String displayName) {
        return new AvailabilityResponse(!userRepository.existsByDisplayNameIgnoreCase(displayName.trim()));
    }

    @Transactional(readOnly = true)
    public UserSummaryResponse getCurrentUser(UUID userId) {
        User user =
                userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        // The app calls /api/auth/me at every start: this is what keeps a 90-day token user active (KAN-108).
        userActivityService.recordActivity(userId);
        return UserSummaryResponse.from(user);
    }

    /**
     * End of the onboarding that follows an Apple or Google sign-up (GYM-161). The profile itself
     * is saved through the usual profile endpoints just before; this only lifts the lock. Calling
     * it again keeps the first date.
     */
    @Transactional
    public UserSummaryResponse completeProfile(UUID userId) {
        User user =
                userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (user.getProfileCompletedAt() == null) {
            user.setProfileCompletedAt(Instant.now());
        }
        return UserSummaryResponse.from(user);
    }

    private AuthResponse issueAuthResponse(User user) {
        String token = jwtService.generateToken(user);
        return AuthResponse.of(token, jwtService.expirationSeconds(), UserSummaryResponse.from(user));
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase();
    }
}
