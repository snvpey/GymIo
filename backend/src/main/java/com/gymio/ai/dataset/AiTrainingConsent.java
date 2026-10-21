package com.gymio.ai.dataset;

/**
 * Consent code that gates every write to the AI training dataset. Stored in the existing
 * free-form {@code consents.consent_type} column, no dedicated table.
 */
public final class AiTrainingConsent {

    public static final String CONSENT_TYPE = "AI_TRAINING";

    private AiTrainingConsent() {}
}
