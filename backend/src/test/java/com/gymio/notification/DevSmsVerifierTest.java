package com.gymio.notification;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class DevSmsVerifierTest {

    @Test
    void withDevCode_acceptsOnlyThatCode() {
        DevSmsVerifier verifier = new DevSmsVerifier("123456");

        assertThat(verifier.isAvailable()).isTrue();
        assertThat(verifier.sendCode("+33612345678")).isTrue();
        assertThat(verifier.checkCode("+33612345678", "123456")).isTrue();
        assertThat(verifier.checkCode("+33612345678", "654321")).isFalse();
    }

    @Test
    void withoutDevCode_isUnavailableAndAcceptsNothing() {
        DevSmsVerifier verifier = new DevSmsVerifier("");

        assertThat(verifier.isAvailable()).isFalse();
        assertThat(verifier.sendCode("+33612345678")).isFalse();
        assertThat(verifier.checkCode("+33612345678", "")).isFalse();
    }
}
