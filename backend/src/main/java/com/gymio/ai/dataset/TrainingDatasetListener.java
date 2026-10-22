package com.gymio.ai.dataset;

import com.gymio.privacy.AccountDeletionEvent;
import com.gymio.privacy.ConsentRevokedEvent;
import com.gymio.session.SessionCompletedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Bridges operational events to the dataset. Collection runs after the session transaction has
 * committed, in its own transaction (REQUIRES_NEW on the service method), and never propagates an error: a dataset failure must never
 * make completing a session fail. Purges run synchronously inside the caller's transaction, so a
 * consent withdrawal or an account deletion cannot succeed while leaving samples behind.
 */
@Component
public class TrainingDatasetListener {

    private static final Logger log = LoggerFactory.getLogger(TrainingDatasetListener.class);

    private final TrainingDatasetService trainingDatasetService;

    public TrainingDatasetListener(TrainingDatasetService trainingDatasetService) {
        this.trainingDatasetService = trainingDatasetService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onSessionCompleted(SessionCompletedEvent event) {
        try {
            trainingDatasetService.collectCompletedSession(event.userId(), event.sessionId());
        } catch (RuntimeException e) {
            log.warn("AI dataset collection failed for a completed session, ignored", e);
        }
    }

    @EventListener
    public void onConsentRevoked(ConsentRevokedEvent event) {
        if (AiTrainingConsent.CONSENT_TYPE.equals(event.consentType())) {
            trainingDatasetService.purgeContributor(event.userId());
        }
    }

    @EventListener
    public void onAccountDeletion(AccountDeletionEvent event) {
        trainingDatasetService.purgeContributor(event.userId());
    }
}
