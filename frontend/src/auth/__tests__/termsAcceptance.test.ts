import { getTermsStatus, TERMS_CONSENT_TYPE } from "../termsAcceptance";
import type { Consent } from "@/services/privacyService";

function terms(granted: boolean, policyVersion: string | null): Consent {
  return { consentType: TERMS_CONSENT_TYPE, granted, grantedAt: null, revokedAt: null, policyVersion };
}

describe("getTermsStatus", () => {
  it("is notAccepted when there is no terms consent", () => {
    expect(getTermsStatus([], "v2")).toBe("notAccepted");
    expect(getTermsStatus(undefined, "v2")).toBe("notAccepted");
  });

  it("is notAccepted when the terms consent was revoked", () => {
    expect(getTermsStatus([terms(false, "v2")], "v2")).toBe("notAccepted");
  });

  it("is accepted when granted for the current version", () => {
    expect(getTermsStatus([terms(true, "v2")], "v2")).toBe("accepted");
  });

  it("is outdated when granted for an older version", () => {
    expect(getTermsStatus([terms(true, "v1")], "v2")).toBe("outdated");
  });

  it("is outdated when granted before versions were recorded", () => {
    expect(getTermsStatus([terms(true, null)], "v2")).toBe("outdated");
  });

  it("falls back to the granted flag when the current version is unknown", () => {
    expect(getTermsStatus([terms(true, null)], undefined)).toBe("accepted");
  });

  it("ignores other consent types", () => {
    const other: Consent = { ...terms(true, "v2"), consentType: "ANALYTICS" };
    expect(getTermsStatus([other], "v2")).toBe("notAccepted");
  });
});
