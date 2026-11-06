package com.gymio.notification;

/**
 * Sends and checks one-time SMS codes for a phone number in E.164 format (+33612345678). The
 * provider generates, stores and expires the code itself, the backend never sees it.
 */
public interface SmsVerifier {

    /** @return false when the provider is unreachable or refused the number */
    boolean sendCode(String phoneE164);

    /** @return true only when the code is the one sent to this number and still valid */
    boolean checkCode(String phoneE164, String code);

    /** False when no provider and no dev code are configured: the feature is then unavailable. */
    boolean isAvailable();
}
