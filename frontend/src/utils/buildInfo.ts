import Constants from "expo-constants";

/**
 * Which code the app runs (GYM-192): the git branch in dev and preview builds, the version in a
 * build of the EAS "production" profile. The values come from app.config.js (extra.buildInfo).
 */
export type BuildInfo = {
  /** true in a build of the EAS "production" profile (TestFlight, App Store). */
  release: boolean;
  /** "feature/GYM-192", or "@1a2b3c4" when only the commit is known. null in release. */
  branch: string | null;
  /** app.json version, "0.1.0". */
  version: string;
};

type ExtraBuildInfo = { release?: boolean; branch?: string | null };

export function readBuildInfo(expoConfig = Constants.expoConfig): BuildInfo {
  const extra = (expoConfig?.extra?.buildInfo ?? {}) as ExtraBuildInfo;
  return {
    release: extra.release === true,
    branch: extra.branch ?? null,
    version: expoConfig?.version ?? "?",
  };
}

/** Short text for the loading screen and Réglages: "v0.1.0" in release, else the branch. */
export function buildLabel(info: BuildInfo = readBuildInfo()): string {
  if (info.release || !info.branch) return `v${info.version}`;
  return info.branch;
}
