package com.gymio.media.dto;

/**
 * Returned after a successful upload - {@code url} is a relative, signed and time-limited path
 * ({@code /api/media/files/<uuid>.<ext>?exp=...&sig=...}) the frontend resolves against its API origin.
 */
public record MediaUploadResponse(String url) {}
