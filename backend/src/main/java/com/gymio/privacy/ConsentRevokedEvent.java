package com.gymio.privacy;

import java.util.UUID;

/** Published inside the transaction that turns a previously granted consent off. */
public record ConsentRevokedEvent(UUID userId, String consentType) {}
