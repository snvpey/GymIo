package com.gymio.auth.dto;

import jakarta.validation.constraints.Size;

/** phoneNumber is optional: when absent, the code goes to the number already on the account. */
public record PhoneCodeRequest(@Size(max = 30) String phoneNumber) {}
