package com.gymio.auth.apple;

import com.gymio.user.UserRepository;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * GYM-197. Exchanges Apple's one-time authorization code for the refresh token (kept to revoke
 * the authorization when the account is deleted) in the background, once the sign-in has been
 * committed. The app used to wait for this call to Apple before getting its answer.
 */
@Component
public class AppleRefreshTokenRecorder implements DisposableBean {

    private final AppleTokenClient tokenClient;
    private final UserRepository userRepository;
    private final TransactionTemplate transactionTemplate;
    private final ExecutorService executor;

    @Autowired
    public AppleRefreshTokenRecorder(
            AppleTokenClient tokenClient, UserRepository userRepository, PlatformTransactionManager transactionManager) {
        this(tokenClient, userRepository, transactionManager, Executors.newSingleThreadExecutor(runnable -> {
            Thread thread = new Thread(runnable, "apple-token-exchange");
            thread.setDaemon(true);
            return thread;
        }));
    }

    AppleRefreshTokenRecorder(
            AppleTokenClient tokenClient,
            UserRepository userRepository,
            PlatformTransactionManager transactionManager,
            ExecutorService executor) {
        this.tokenClient = tokenClient;
        this.userRepository = userRepository;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.executor = executor;
    }

    /**
     * Schedules the exchange after the current transaction commits (the account may have just been
     * created), or right away outside a transaction. Does nothing without a code.
     */
    public void recordLater(UUID userId, String authorizationCode) {
        if (userId == null || authorizationCode == null || authorizationCode.isBlank()) {
            return;
        }
        Runnable submit = () -> executor.execute(() -> exchangeAndStore(userId, authorizationCode));
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    submit.run();
                }
            });
        } else {
            submit.run();
        }
    }

    void exchangeAndStore(UUID userId, String authorizationCode) {
        // The client is best effort and never throws: no token, no revocation on deletion, nothing else.
        tokenClient.exchangeCodeForRefreshToken(authorizationCode).ifPresent(token -> transactionTemplate.executeWithoutResult(
                status -> userRepository.storeAppleRefreshTokenIfMissing(userId, token)));
    }

    @Override
    public void destroy() {
        executor.shutdown();
    }
}
