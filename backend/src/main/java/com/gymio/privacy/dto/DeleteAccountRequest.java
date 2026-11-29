package com.gymio.privacy.dto;

import jakarta.validation.constraints.Size;

/**
 * password: required for accounts created with e-mail + password.
 * confirmation: the word "SUPPRIMER", accepted instead of the password for accounts that sign in
 * with Google or Apple (their password is random and unknown to the user).
 */
public record DeleteAccountRequest(@Size(max = 200) String password, @Size(max = 50) String confirmation) {}
