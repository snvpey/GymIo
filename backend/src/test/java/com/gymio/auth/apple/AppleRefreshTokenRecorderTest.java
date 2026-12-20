package com.gymio.auth.apple;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gymio.user.UserRepository;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.AbstractExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class AppleRefreshTokenRecorderTest {

    private final AppleTokenClient tokenClient = mock(AppleTokenClient.class);
    private final UserRepository userRepository = mock(UserRepository.class);
    private final UUID userId = UUID.randomUUID();
    private AppleRefreshTokenRecorder recorder;

    @BeforeEach
    void setUp() {
        recorder = new AppleRefreshTokenRecorder(
                tokenClient, userRepository, mock(PlatformTransactionManager.class), new DirectExecutor());
    }

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void outsideATransaction_exchangesAndStoresRightAway() {
        when(tokenClient.exchangeCodeForRefreshToken("code")).thenReturn(Optional.of("refresh"));

        recorder.recordLater(userId, "code");

        verify(userRepository).storeAppleRefreshTokenIfMissing(userId, "refresh");
    }

    @Test
    void insideATransaction_waitsForTheCommit() {
        when(tokenClient.exchangeCodeForRefreshToken("code")).thenReturn(Optional.of("refresh"));
        TransactionSynchronizationManager.initSynchronization();

        recorder.recordLater(userId, "code");
        verify(tokenClient, never()).exchangeCodeForRefreshToken(anyString());

        for (TransactionSynchronization synchronization : TransactionSynchronizationManager.getSynchronizations()) {
            synchronization.afterCommit();
        }
        verify(userRepository).storeAppleRefreshTokenIfMissing(userId, "refresh");
    }

    @Test
    void noCode_orNoTokenFromApple_storesNothing() {
        recorder.recordLater(userId, null);
        recorder.recordLater(userId, " ");
        verify(tokenClient, never()).exchangeCodeForRefreshToken(any());

        when(tokenClient.exchangeCodeForRefreshToken("code")).thenReturn(Optional.empty());
        recorder.recordLater(userId, "code");
        verify(userRepository, never()).storeAppleRefreshTokenIfMissing(any(), any());
    }

    /** Runs tasks on the calling thread, so the tests stay synchronous. */
    private static final class DirectExecutor extends AbstractExecutorService {
        private boolean shutdown;

        @Override
        public void execute(Runnable command) {
            command.run();
        }

        @Override
        public void shutdown() {
            shutdown = true;
        }

        @Override
        public List<Runnable> shutdownNow() {
            shutdown = true;
            return List.of();
        }

        @Override
        public boolean isShutdown() {
            return shutdown;
        }

        @Override
        public boolean isTerminated() {
            return shutdown;
        }

        @Override
        public boolean awaitTermination(long timeout, TimeUnit unit) {
            return true;
        }
    }
}
