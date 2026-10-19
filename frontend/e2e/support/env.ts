/** URLs used by the E2E suite. Override with env vars when the stack runs elsewhere. */
export const APP_URL = process.env.E2E_BASE_URL ?? "http://localhost:8081";
// Must match the URL the app itself calls (EXPO_PUBLIC_API_BASE_URL, see src/services/apiClient.ts).
export const API_URL = (process.env.E2E_API_URL ?? process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api").replace(
  /\/$/,
  "",
);
// Same key as src/auth/useAuthStore.ts (stored in localStorage on web, see src/utils/secureStorage.web.ts).
export const TOKEN_STORAGE_KEY = "gymio.auth.token";
