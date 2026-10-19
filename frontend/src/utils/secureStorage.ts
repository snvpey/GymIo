import * as SecureStore from "expo-secure-store";

/**
 * Small key/value storage used for the auth token and local UI preferences.
 * Native (iOS/Android): expo-secure-store (Keychain / Keystore).
 * Web: see secureStorage.web.ts - expo-secure-store has no web implementation,
 * Metro picks the .web.ts file automatically when bundling for the browser.
 */
export const secureStorage = {
  getItem: (key: string): Promise<string | null> => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string): Promise<void> => SecureStore.setItemAsync(key, value),
  removeItem: (key: string): Promise<void> => SecureStore.deleteItemAsync(key),
};
