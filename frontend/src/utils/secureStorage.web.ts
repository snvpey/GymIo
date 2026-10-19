/**
 * Web variant of secureStorage.ts (same API). expo-secure-store is not
 * available in the browser, so the web build (used for the Playwright E2E
 * tests, see e2e/README.md) falls back to localStorage. Not a secure store:
 * the web target is a dev/test target only, the product is the mobile app.
 */
function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const secureStorage = {
  getItem: async (key: string): Promise<string | null> => storage()?.getItem(key) ?? null,
  setItem: async (key: string, value: string): Promise<void> => {
    storage()?.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    storage()?.removeItem(key);
  },
};
