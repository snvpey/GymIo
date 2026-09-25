package com.gymio.privacy.dto;

import com.gymio.privacy.Consent;
import java.time.Instant;

public record ConsentResponse(
        String consentType, boolean granted, Instant grantedAt, Instant revokedAt, String policyVersion) {

    public static ConsentResponse from(Consent consent) {
        return new ConsentResponse(
                consent.getConsentType(),
                consent.isGranted(),
                consent.getGrantedAt(),
                consent.getRevokedAt(),
                consent.getPolicyVersion());
    }
}
