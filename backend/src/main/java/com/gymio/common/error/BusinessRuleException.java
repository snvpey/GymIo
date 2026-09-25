package com.gymio.common.error;

/**
 * Thrown when a request violates a business rule (e.g. an AI-generated
 * workout that the Rules Engine rejects, or a set that does not match its
 * exercise's allowed measurement profile). Distinct from validation errors,
 * which are caught before business logic runs.
 */
public class BusinessRuleException extends RuntimeException {

    private final String errorCode;

    public BusinessRuleException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
