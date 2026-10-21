package com.gymio.privacy;

/**
 * Consent type codes the backend itself enforces. {@link Consent#getConsentType()} stays a free
 * string (other types such as ANALYTICS or MARKETING are only displayed by the frontend), but the
 * codes listed here gate writes server side, so they must not drift from the frontend constants.
 */
public final class ConsentTypes {

    /**
     * Weight, height and other body measurements. Weight crossed with height is health data for
     * the CNIL (GDPR art. 9), so recording any of it requires this explicit consent (KAN-106).
     */
    public static final String BODY_DATA = "BODY_DATA";

    /** Error code returned (422) when a body data write is attempted without {@link #BODY_DATA}. */
    public static final String BODY_DATA_CONSENT_REQUIRED_ERROR = "privacy.body-data-consent-required";

    private ConsentTypes() {}
}
