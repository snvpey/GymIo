package com.gymio.fonte;

import com.gymio.session.SessionCompletedEvent;
import com.gymio.session.SessionDeletedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * GYM-215: a completed session earns Fonte, a deleted one takes it back. Synchronous listeners,
 * so the gain is part of the same transaction as the session change.
 */
@Component
class FonteSessionListener {

    private final FonteService fonteService;

    FonteSessionListener(FonteService fonteService) {
        this.fonteService = fonteService;
    }

    @EventListener
    void onCompleted(SessionCompletedEvent event) {
        fonteService.award(event.userId(), FonteSource.SESSION, event.sessionId());
    }

    @EventListener
    void onDeleted(SessionDeletedEvent event) {
        fonteService.revoke(event.userId(), FonteSource.SESSION, event.sessionId());
    }
}
