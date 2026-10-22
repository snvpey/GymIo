import { apiClient } from "./apiClient";

/**
 * Consent gating every body measurement write (weight, height, circumferences). The backend
 * refuses those writes with errorCode BODY_DATA_CONSENT_REQUIRED_ERROR until it is granted
 * (KAN-106, GDPR art. 9). Must match com.gymio.privacy.ConsentTypes.
 */
export const BODY_DATA_CONSENT = "BODY_DATA";
export const BODY_DATA_CONSENT_REQUIRED_ERROR = "privacy.body-data-consent-required";

export interface Consent {
  consentType: string;
  granted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
  policyVersion: string | null;
}

export interface DataExport {
  profile: unknown;
  bodyMeasurements: unknown[];
  workouts: unknown[];
  sessions: unknown[];
  consents: Consent[];
  exportedAt: string;
}

export interface PolicyVersion {
  currentPolicyVersion: string;
}

export const privacyService = {
  getPolicyVersion: () => apiClient.get<PolicyVersion>("/privacy/policy-version"),
  getConsents: () => apiClient.get<Consent[]>("/privacy/consents"),
  updateConsent: (consentType: string, granted: boolean) =>
    apiClient.put<Consent>(`/privacy/consents/${consentType}`, { granted }),
  exportData: () => apiClient.get<DataExport>("/privacy/export"),
  deleteAccount: (password: string) => apiClient.delete<void>("/privacy/account", { password }),
};
