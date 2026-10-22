package com.gymio.common.enums;

/**
 * Application role of a user (Besoin.txt section 61, "gestion des rôles"). Every account is
 * {@link #USER} at registration; {@link #ADMIN} is granted only directly in the database, never
 * through the public API (no self-promotion path).
 */
public enum UserRole {
    USER,
    ADMIN;

    /** Spring Security authority name, e.g. {@code ROLE_ADMIN}. */
    public String authority() {
        return "ROLE_" + name();
    }
}
