/**
 * Outgoing e-mails (Resend) and SMS verification codes (Twilio Verify). Each channel has a real
 * provider, used only when its credentials are configured, and a logging fallback for dev and
 * tests, so the rest of the app never needs a null check.
 */
package com.gymio.notification;
