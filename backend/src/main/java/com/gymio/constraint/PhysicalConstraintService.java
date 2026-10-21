package com.gymio.constraint;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.common.error.ResourceNotFoundException;
import com.gymio.constraint.dto.PhysicalConstraintsResponse;
import com.gymio.privacy.Consent;
import com.gymio.privacy.ConsentRepository;
import com.gymio.user.User;
import com.gymio.user.UserRepository;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PhysicalConstraintService {

    /** Consent code gating any storage or use of physical constraints. */
    public static final String CONSENT_TYPE = "PHYSICAL_CONSTRAINTS";

    /** i18n error code returned when the consent is missing (frontend: {@code errors.<code>}). */
    public static final String CONSENT_REQUIRED_ERROR = "privacy.physicalConstraintsConsentRequired";

    private final PhysicalConstraintRepository physicalConstraintRepository;
    private final ConsentRepository consentRepository;
    private final UserRepository userRepository;

    public PhysicalConstraintService(
            PhysicalConstraintRepository physicalConstraintRepository,
            ConsentRepository consentRepository,
            UserRepository userRepository) {
        this.physicalConstraintRepository = physicalConstraintRepository;
        this.consentRepository = consentRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public PhysicalConstraintsResponse get(UUID userId) {
        return new PhysicalConstraintsResponse(
                isConsentGranted(userId), storedBodyAreas(userId), Arrays.asList(BodyArea.values()));
    }

    /** Replaces the whole set. Refused without the {@value #CONSENT_TYPE} consent, even for an empty list. */
    @Transactional
    public PhysicalConstraintsResponse replace(UUID userId, Collection<BodyArea> bodyAreas) {
        if (!isConsentGranted(userId)) {
            throw new BusinessRuleException(
                    CONSENT_REQUIRED_ERROR, "Physical constraints require the PHYSICAL_CONSTRAINTS consent");
        }
        // Bulk delete clears the persistence context, so the user is loaded after it, not before.
        physicalConstraintRepository.deleteAllByUserId(userId);
        User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Instant now = Instant.now();
        Set<BodyArea> distinct = bodyAreas.isEmpty() ? EnumSet.noneOf(BodyArea.class) : EnumSet.copyOf(bodyAreas);
        physicalConstraintRepository.saveAll(distinct.stream()
                .map(area -> {
                    PhysicalConstraint constraint = new PhysicalConstraint();
                    constraint.setUser(user);
                    constraint.setBodyArea(area);
                    constraint.setCreatedAt(now);
                    return constraint;
                })
                .toList());

        return get(userId);
    }

    /** Explicit user-requested deletion. Allowed without consent: deleting is always possible. */
    @Transactional
    public void deleteAll(UUID userId) {
        physicalConstraintRepository.deleteAllByUserId(userId);
    }

    /**
     * Areas the Rules Engine may use. Empty unless the consent is currently granted: stored rows are
     * normally deleted on revocation, this is a second guard so they are never used without consent.
     */
    @Transactional(readOnly = true)
    public Set<BodyArea> activeBodyAreas(UUID userId) {
        if (!isConsentGranted(userId)) {
            return Set.of();
        }
        List<BodyArea> stored = storedBodyAreas(userId);
        return stored.isEmpty() ? Set.of() : EnumSet.copyOf(stored);
    }

    /** Stored areas regardless of consent, for the data export (right of access). */
    @Transactional(readOnly = true)
    public List<BodyArea> storedBodyAreas(UUID userId) {
        return physicalConstraintRepository.findByUserIdOrderByBodyAreaAsc(userId).stream()
                .map(PhysicalConstraint::getBodyArea)
                .toList();
    }

    private boolean isConsentGranted(UUID userId) {
        return consentRepository
                .findByUserIdAndConsentType(userId, CONSENT_TYPE)
                .map(Consent::isGranted)
                .orElse(false);
    }
}
