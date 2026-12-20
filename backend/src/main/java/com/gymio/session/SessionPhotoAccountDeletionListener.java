package com.gymio.session;

import com.gymio.privacy.AccountDeletionEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Deletes the session photos with the account (GYM-208, RGPD): the session rows cascade with the
 * users row, but the photos live in the media store. Best effort: a storage error never blocks
 * the account deletion itself.
 */
@Component
public class SessionPhotoAccountDeletionListener {

    private static final Logger log = LoggerFactory.getLogger(SessionPhotoAccountDeletionListener.class);

    private final SessionPhotoService sessionPhotoService;

    public SessionPhotoAccountDeletionListener(SessionPhotoService sessionPhotoService) {
        this.sessionPhotoService = sessionPhotoService;
    }

    @EventListener
    public void onAccountDeletion(AccountDeletionEvent event) {
        try {
            sessionPhotoService.deletePhotosOf(event.userId());
        } catch (RuntimeException e) {
            log.warn("Session photos of deleted user {} could not be removed", event.userId(), e);
        }
    }
}
