package com.gymio.privacy;

import java.util.UUID;

/**
 * Published inside the account deletion transaction, just before the user row is removed. Data
 * stores that are not linked to {@code users} by a cascading foreign key (e.g. the AI training
 * dataset, KAN-77) must purge themselves synchronously on this event.
 */
public record AccountDeletionEvent(UUID userId) {}
