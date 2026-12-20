package com.gymio.social;

import com.gymio.privacy.AccountDeletionEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Deletes the images of the user's posts with the account (GYM-202, RGPD): the posts rows cascade
 * with the users row, but the images live in the media store. Best effort: a storage error never
 * blocks the account deletion itself.
 */
@Component
public class PostAccountDeletionListener {

    private static final Logger log = LoggerFactory.getLogger(PostAccountDeletionListener.class);

    private final PostService postService;

    public PostAccountDeletionListener(PostService postService) {
        this.postService = postService;
    }

    @EventListener
    public void onAccountDeletion(AccountDeletionEvent event) {
        try {
            postService.deleteImagesOf(event.userId());
        } catch (RuntimeException e) {
            log.warn("Post images of deleted user {} could not be removed", event.userId(), e);
        }
    }
}
