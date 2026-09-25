package com.gymio.media.dto;

/** Returned after a successful upload - {@code url} is a relative path the frontend resolves against its API origin. */
public record MediaUploadResponse(String url) {}
