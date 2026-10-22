package com.gymio.constraint;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.common.error.BusinessRuleException;
import com.gymio.privacy.Consent;
import com.gymio.privacy.ConsentRepository;
import com.gymio.user.UserRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class PhysicalConstraintServiceTest {

    @Mock
    private PhysicalConstraintRepository physicalConstraintRepository;

    @Mock
    private ConsentRepository consentRepository;

    @Mock
    private UserRepository userRepository;

    private PhysicalConstraintService service;

    private final UUID userId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new PhysicalConstraintService(physicalConstraintRepository, consentRepository, userRepository);
    }

    @Test
    void activeBodyAreas_isEmptyWithoutConsentEvenIfRowsRemain() {
        when(consentRepository.findByUserIdAndConsentType(userId, PhysicalConstraintService.CONSENT_TYPE))
                .thenReturn(Optional.empty());

        assertThat(service.activeBodyAreas(userId)).isEmpty();
        verify(physicalConstraintRepository, never()).findByUserIdOrderByBodyAreaAsc(any());
    }

    @Test
    void activeBodyAreas_returnsStoredAreasWithConsent() {
        when(consentRepository.findByUserIdAndConsentType(userId, PhysicalConstraintService.CONSENT_TYPE))
                .thenReturn(Optional.of(consent(true)));
        PhysicalConstraint knee = new PhysicalConstraint();
        knee.setBodyArea(BodyArea.KNEE);
        when(physicalConstraintRepository.findByUserIdOrderByBodyAreaAsc(userId)).thenReturn(List.of(knee));

        assertThat(service.activeBodyAreas(userId)).containsExactly(BodyArea.KNEE);
    }

    @Test
    void replace_refusesRevokedConsentWithI18nCode() {
        when(consentRepository.findByUserIdAndConsentType(userId, PhysicalConstraintService.CONSENT_TYPE))
                .thenReturn(Optional.of(consent(false)));

        assertThatThrownBy(() -> service.replace(userId, List.of(BodyArea.ANKLE)))
                .isInstanceOf(BusinessRuleException.class)
                .extracting(ex -> ((BusinessRuleException) ex).getErrorCode())
                .isEqualTo(PhysicalConstraintService.CONSENT_REQUIRED_ERROR);
        verify(physicalConstraintRepository, never()).deleteAllByUserId(any());
    }

    private static Consent consent(boolean granted) {
        Consent consent = new Consent();
        consent.setConsentType(PhysicalConstraintService.CONSENT_TYPE);
        consent.setGranted(granted);
        return consent;
    }
}
