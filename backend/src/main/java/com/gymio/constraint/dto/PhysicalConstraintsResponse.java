package com.gymio.constraint.dto;

import com.gymio.constraint.BodyArea;
import java.util.List;

/**
 * {@code consentGranted} lets the app show the consent step before the area picker without a
 * second call. {@code availableBodyAreas} is the closed list the app may offer (labels are i18n
 * codes on the frontend, {@code physicalConstraints.area.<CODE>}).
 */
public record PhysicalConstraintsResponse(
        boolean consentGranted, List<BodyArea> bodyAreas, List<BodyArea> availableBodyAreas) {}
