package com.gymio.privacy.dto;

import java.time.Instant;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * One media file uploaded by the user, in the data export (KAN-109). Only metadata and a download
 * URL, never the binary.
 *
 * @param usage AVATAR, EXERCISE_PHOTO or EXERCISE_VIDEO
 * @param exerciseId custom exercise the file belongs to, null for the avatar
 * @param contentType null if the server cannot tell
 * @param sizeBytes null if the file is missing on the server
 * @param storedAt file date on the server, null if the file is missing
 */
public record ExportedMediaResponse(
        String filename,
        String usage,
        UUID exerciseId,
        String contentType,
        Long sizeBytes,
        Instant storedAt,
        String url) {

    public ExportedMediaResponse withUrl(UnaryOperator<String> mapper) {
        return new ExportedMediaResponse(filename, usage, exerciseId, contentType, sizeBytes, storedAt, mapper.apply(url));
    }
}
