import { apiClient } from "./apiClient";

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
