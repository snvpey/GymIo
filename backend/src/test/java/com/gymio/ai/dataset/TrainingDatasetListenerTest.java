package com.gymio.ai.dataset;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.privacy.AccountDeletionEvent;
import com.gymio.privacy.ConsentRevokedEvent;
import com.gymio.session.SessionCompletedEvent;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class TrainingDatasetListenerTest {

    @Mock
    private TrainingDatasetService trainingDatasetService;

    @Test
    void sessionCompleted_collectionFailureNeverPropagates() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        when(trainingDatasetService.collectCompletedSession(userId, sessionId)).thenThrow(new IllegalStateException("boom"));
        TrainingDatasetListener listener = new TrainingDatasetListener(trainingDatasetService);

        assertThatCode(() -> listener.onSessionCompleted(new SessionCompletedEvent(userId, sessionId)))
                .doesNotThrowAnyException();
    }

    @Test
    void aiTrainingConsentRevoked_purgesContributor() {
        UUID userId = UUID.randomUUID();
        new TrainingDatasetListener(trainingDatasetService)
                .onConsentRevoked(new ConsentRevokedEvent(userId, AiTrainingConsent.CONSENT_TYPE));

        verify(trainingDatasetService).purgeContributor(userId);
    }

    @Test
    void otherConsentRevoked_doesNotPurge() {
        new TrainingDatasetListener(trainingDatasetService)
                .onConsentRevoked(new ConsentRevokedEvent(UUID.randomUUID(), "MARKETING"));

        verify(trainingDatasetService, never()).purgeContributor(any());
    }

    @Test
    void accountDeletion_purgesContributor() {
        UUID userId = UUID.randomUUID();
        new TrainingDatasetListener(trainingDatasetService).onAccountDeletion(new AccountDeletionEvent(userId));

        verify(trainingDatasetService).purgeContributor(userId);
    }
}
