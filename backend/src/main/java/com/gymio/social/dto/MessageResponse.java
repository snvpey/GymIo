package com.gymio.social.dto;

import java.time.Instant;
import java.util.UUID;

/** A private message (GYM-203). {@code mine}: sent by the viewer (no report on it). */
public record MessageResponse(UUID id, String body, Instant createdAt, boolean mine) {}
