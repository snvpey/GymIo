import { apiClient } from "./apiClient";
import { resolveMediaUrl } from "./mediaService";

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

export interface ExportedMedia {
  filename: string;
  usage: "AVATAR" | "EXERCISE_PHOTO" | "EXERCISE_VIDEO";
  exerciseId: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  storedAt: string | null;
  url: string;
}

/**
 * GET /privacy/export, formatVersion 2 since KAN-109 (session details, custom exercises, media),
 * 3 since GYM-178 (social: public profile settings, follows, requests, blocks, shared sessions,
 * kudos, comments and reports).
 */
export interface DataExport {
  formatVersion: number;
  profile: unknown;
  bodyMeasurements: unknown[];
  physicalConstraints: string[];
  workouts: unknown[];
  sessions: unknown[];
  sessionDetails: unknown[];
  customExercises: unknown[];
  media: ExportedMedia[];
  consents: Consent[];
  /** Absent before format version 3. */
  social?: unknown;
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
  // Media URLs come back relative and signed: made absolute so the shared JSON links really download.
  exportData: () =>
    apiClient.get<DataExport>("/privacy/export").then((data) => withAbsoluteMediaUrls(data)),
  /**
   * E-mail accounts confirm with their password. Google/Apple accounts (socialLogin) have a random
   * password, so they confirm by typing "SUPPRIMER" instead.
   */
  deleteAccount: (secret: string, socialLogin = false) =>
    apiClient.delete<void>("/privacy/account", socialLogin ? { confirmation: secret } : { password: secret }),
};

export function withAbsoluteMediaUrls(data: DataExport): DataExport {
  return { ...data, media: (data.media ?? []).map((item) => ({ ...item, url: resolveMediaUrl(item.url) })) };
}
