import type { Consent } from "@/services/privacyService";

export const TERMS_CONSENT_TYPE = "TERMS_AND_CONDITIONS";

export type TermsStatus = "accepted" | "notAccepted" | "outdated";

/**
 * KAN-105: the terms count as accepted only if the TERMS_AND_CONDITIONS consent is granted AND
 * was granted for the version currently in force (backend `gymio.legal.current-policy-version`).
 * A consent granted without a version (before KAN-105) or for an older version is "outdated":
 * the terms screen is shown again, with a message saying the terms changed.
 *
 * `currentVersion` is undefined when the version could not be fetched (e.g. offline): we then fall
 * back to the granted flag alone rather than locking the user out of the app.
 */
export function getTermsStatus(consents: Consent[] | undefined, currentVersion: string | undefined): TermsStatus {
  const terms = consents?.find((c) => c.consentType === TERMS_CONSENT_TYPE);
  if (!terms?.granted) {
    return "notAccepted";
  }
  if (currentVersion === undefined) {
    return "accepted";
  }
  return terms.policyVersion === currentVersion ? "accepted" : "outdated";
}
