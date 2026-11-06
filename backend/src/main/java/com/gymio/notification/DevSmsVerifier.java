package com.gymio.notification;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Fallback used when Twilio is not configured. With a dev code (dev profile only), no SMS leaves
 * the server and that fixed code is accepted. Without one, SMS verification is reported as
 * unavailable, so a misconfigured prod never accepts a guessable code.
 */
public class DevSmsVerifier implements SmsVerifier {

    private static final Logger log = LoggerFactory.getLogger(DevSmsVerifier.class);

    private final String devCode;

    public DevSmsVerifier(String devCode) {
        this.devCode = devCode == null ? "" : devCode.trim();
    }

    @Override
    public boolean sendCode(String phoneE164) {
        if (!isAvailable()) {
            return false;
        }
        log.info("SMS not sent (Twilio not configured). Use the dev code {} to verify the number.", devCode);
        return true;
    }

    @Override
    public boolean checkCode(String phoneE164, String code) {
        return isAvailable() && devCode.equals(code == null ? "" : code.trim());
    }

    @Override
    public boolean isAvailable() {
        return !devCode.isEmpty();
    }
}
