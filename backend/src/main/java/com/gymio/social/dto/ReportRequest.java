package com.gymio.social.dto;

import jakarta.validation.constraints.Size;

/** {@code reason} is optional free text. */
public record ReportRequest(@Size(max = 500) String reason) {}
