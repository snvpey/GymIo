package com.gymio.social.dto;

import java.util.UUID;

public record SessionSharingResponse(UUID sessionId, boolean shared) {}
