package com.gymio.user;

import com.gymio.privacy.AccountDeletionEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Deletes the avatar file with the account (GYM-125, RGPD): the users row cascades everything
 * else, but the photo lives in the media store. Best effort: a storage error never blocks the
 * account deletion itself.
 */
@Component
public class AvatarAccountDeletionListener {

    private static final Logger log = LoggerFactory.getLogger(AvatarAccountDeletionListener.class);

    private final UserService userService;

    public AvatarAccountDeletionListener(UserService userService) {
        this.userService = userService;
    }

    @EventListener
    public void onAccountDeletion(AccountDeletionEvent event) {
        try {
            userService.deleteAvatarFileOf(event.userId());
        } catch (RuntimeException e) {
            log.warn("Avatar file of deleted user {} could not be removed", event.userId(), e);
        }
    }
}
