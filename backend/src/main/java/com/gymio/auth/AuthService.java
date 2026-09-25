package com.gymio.auth;

import com.gymio.auth.dto.AuthResponse;
import com.gymio.auth.dto.AvailabilityResponse;
import com.gymio.auth.dto.LoginRequest;
import com.gymio.auth.dto.RegisterRequest;
import com.gymio.auth.dto.UserSummaryResponse;
import com.gymio.auth.exception.InvalidCredentialsException;
import com.gymio.auth.security.JwtService;
import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import com.gymio.user.UserService;
import com.gymio.user.dto.BodyMeasurementRequest;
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

    public AuthService(
            UserRepository userRepository,
            UserService userService,
            PasswordEncoder passwordEncoder,
            JwtService jwtService) {
        this.userRepository = userRepository;
        this.userService = userService;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.email());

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
        try {
            user = userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw new BusinessRuleException("auth.username-already-used", "This pseudo is already taken");
        }

        if (request.weightKg() != null || request.heightCm() != null) {
            userService.recordBodyMeasurement(
                    user.getId(), new BodyMeasurementRequest(request.weightKg(), request.heightCm(), null, null, null));
        }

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
