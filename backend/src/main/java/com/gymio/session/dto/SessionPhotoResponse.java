package com.gymio.session.dto;

import java.util.UUID;
import java.util.function.UnaryOperator;

/** Photo of a finished session (GYM-208), null when there is none. */
public record SessionPhotoResponse(UUID sessionId, String photoUrl) {

    public SessionPhotoResponse withPhotoUrl(UnaryOperator<String> mapper) {
        return new SessionPhotoResponse(sessionId, photoUrl == null ? null : mapper.apply(photoUrl));
    }
}
