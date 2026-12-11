import { secureStorage } from "@/utils/secureStorage";

/**
 * Where a new user stopped in the onboarding (GYM-161), kept on the device per account so that
 * leaving the app mid-way reopens it on the same step with what was already filled in. The
 * Keychain is used because the form holds the birth date and the body measurements.
 */
export interface OnboardingProgress<F> {
  step: number;
  form: F;
}

const keyFor = (userId: string) => `gymio.onboarding.${userId}`;

export async function loadOnboardingProgress<F>(userId: string): Promise<OnboardingProgress<F> | null> {
  try {
    const raw = await secureStorage.getItem(keyFor(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnboardingProgress<F>;
    if (typeof parsed?.step !== "number" || typeof parsed.form !== "object" || parsed.form === null) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveOnboardingProgress<F>(userId: string, progress: OnboardingProgress<F>): Promise<void> {
  return secureStorage.setItem(keyFor(userId), JSON.stringify(progress)).catch(() => {});
}

export function clearOnboardingProgress(userId: string): Promise<void> {
  return secureStorage.removeItem(keyFor(userId)).catch(() => {});
}
