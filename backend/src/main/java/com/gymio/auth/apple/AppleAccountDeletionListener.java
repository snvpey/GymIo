package com.gymio.auth.apple;

import com.gymio.privacy.AccountDeletionEvent;
import com.gymio.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * App Store guideline 5.1.1(v): an app offering Sign in with Apple must revoke the user's Apple
 * tokens when the account is deleted. Runs for user deletions and for the inactive account
 * purge. Best effort: a failed call to Apple never blocks the deletion itself.
 */
@Component
public class AppleAccountDeletionListener {

    private static final Logger log = LoggerFactory.getLogger(AppleAccountDeletionListener.class);

    private final UserRepository userRepository;
    private final AppleTokenClient tokenClient;

    public AppleAccountDeletionListener(UserRepository userRepository, AppleTokenClient tokenClient) {
        this.userRepository = userRepository;
        this.tokenClient = tokenClient;
    }

    @EventListener
    public void onAccountDeletion(AccountDeletionEvent event) {
        userRepository
                .findById(event.userId())
                .map(user -> user.getAppleRefreshToken())
                .filter(token -> !token.isBlank())
                .ifPresent(token -> {
                    if (!tokenClient.revokeRefreshToken(token)) {
                        log.warn("Apple token of deleted user {} could not be revoked", event.userId());
                    }
                });
    }
}
