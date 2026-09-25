package com.gymio.auth.exception;

/**
 * Thrown when a login attempt fails, whether the email is unknown or the
 * password is wrong. Intentionally undifferentiated so the API never reveals
 * whether a given email is registered.
 */
public class InvalidCredentialsException extends RuntimeException {

    public InvalidCredentialsException() {
        super("Invalid email or password");
    }
}
