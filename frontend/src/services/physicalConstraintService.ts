import { apiClient } from "./apiClient";

/** Closed list mirrored from the backend enum com.gymio.constraint.BodyArea (KAN-76). */
export type BodyArea = "ANKLE" | "KNEE" | "HIP" | "LOWER_BACK" | "SHOULDER" | "ELBOW" | "WRIST" | "NECK";

export const PHYSICAL_CONSTRAINTS_CONSENT = "PHYSICAL_CONSTRAINTS";
export const PHYSICAL_CONSTRAINTS_CONSENT_REQUIRED = "privacy.physicalConstraintsConsentRequired";

export interface PhysicalConstraints {
  consentGranted: boolean;
  bodyAreas: BodyArea[];
  availableBodyAreas: BodyArea[];
}

export const physicalConstraintService = {
  get: () => apiClient.get<PhysicalConstraints>("/users/me/physical-constraints"),
  replace: (bodyAreas: BodyArea[]) => apiClient.put<PhysicalConstraints>("/users/me/physical-constraints", { bodyAreas }),
  deleteAll: () => apiClient.delete<void>("/users/me/physical-constraints"),
};
