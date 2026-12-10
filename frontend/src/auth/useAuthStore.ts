import { secureStorage } from "@/utils/secureStorage";
import { create } from "zustand";
import { ApiError, setAuthTokenProvider } from "@/services/apiClient";
import { AppleCredentialInput, AuthResponse, authService, ExperienceLevel, RegisterInput, UserSummary } from "@/services/authService";
import { Sex, userService } from "@/services/userService";
import { BODY_DATA_CONSENT, privacyService } from "@/services/privacyService";

const TOKEN_STORAGE_KEY = "gymio.auth.token";
// Last known /auth/me answer, so a cold start can open the app before the backend answers.
const USER_STORAGE_KEY = "gymio.auth.user";

function persistUser(user: UserSummary | null): Promise<void> {
  return (user ? secureStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user)) : secureStorage.removeItem(USER_STORAGE_KEY)).catch(
    () => {},
  );
}

function parseUser(raw: string | null): UserSummary | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserSummary;
  } catch {
    return null;
  }
}

async function saveSession(response: AuthResponse): Promise<void> {
  await secureStorage.setItem(TOKEN_STORAGE_KEY, response.accessToken);
  await persistUser(response.user);
}

/** 401/403 from the backend: the stored token is invalid, expired or belongs to a deleted account. */
export function isTokenRejected(error: unknown): boolean {
  return error instanceof ApiError && (error.problem.status === 401 || error.problem.status === 403);
}

export type AuthStatus = "restoring" | "authenticated" | "unauthenticated";

/** Apple or Google credential: the only ways to create an account (no password). */
export type SocialCredential = { provider: "google"; idToken: string } | { provider: "apple"; credential: AppleCredentialInput };

/** What the sign-up steps collected, saved on the profile right after the social sign-in. */
export interface SignUpProfile {
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  sex: Sex | null;
  birthDate: string | null;
  declaredLevel: ExperienceLevel | null;
  weightKg: number | null;
  heightCm: number | null;
  bodyDataConsent: boolean;
}

function socialLogin(social: SocialCredential): Promise<AuthResponse> {
  return social.provider === "google" ? authService.loginWithGoogle(social.idToken) : authService.loginWithApple(social.credential);
}

// Independent writes go out together. Weight and height are health data (KAN-106): only recorded
// after the BODY_DATA consent is saved, the backend refuses them otherwise.
async function applySignUpProfile(profile: SignUpProfile): Promise<void> {
  const writes: Promise<unknown>[] = [
    userService.updateProfile({
      displayName: profile.displayName,
      firstName: profile.firstName,
      lastName: profile.lastName,
      birthDate: profile.birthDate,
      sex: profile.sex,
      declaredLevel: profile.declaredLevel,
    }),
  ];
  if (profile.bodyDataConsent) {
    writes.push(
      privacyService.updateConsent(BODY_DATA_CONSENT, true).then(() =>
        profile.weightKg !== null || profile.heightCm !== null
          ? userService.recordBodyMeasurement({ weightKg: profile.weightKg, heightCm: profile.heightCm })
          : undefined,
      ),
    );
  }
  await Promise.allSettled(writes);
}

interface AuthState {
  status: AuthStatus;
  token: string | null;
  user: UserSummary | null;
  restoreSession: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  loginWithApple: (input: AppleCredentialInput) => Promise<void>;
  /** Sign-up: Apple/Google creates (or finds) the account, then the collected profile is saved. */
  signUpWithSocial: (social: SocialCredential, profile: SignUpProfile) => Promise<void>;
  logout: () => Promise<void>;
  /** Re-reads /auth/me (after confirming the e-mail, for example). Silent on failure. */
  refreshUser: () => Promise<void>;
  setUser: (user: UserSummary) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: "restoring",
  token: null,
  user: null,

  restoreSession: async () => {
    const [storedToken, storedUser] = await Promise.all([
      secureStorage.getItem(TOKEN_STORAGE_KEY),
      secureStorage.getItem(USER_STORAGE_KEY).catch(() => null),
    ]);

    if (!storedToken) {
      set({ status: "unauthenticated" });
      return;
    }

    // Optimistic launch: a stored token is enough to open the app right away, with the last known
    // user. /auth/me used to be awaited first, so every cold start waited for the backend (up to
    // a minute when the free Render instance is asleep). It is now checked behind the open app.
    set({ status: "authenticated", token: storedToken, user: parseUser(storedUser) });

    try {
      const user = await authService.me();
      if (get().token !== storedToken) return;
      set({ user });
      await persistUser(user);
    } catch (error) {
      // Only an explicit refusal of the token ends the session. No network, a timeout or a 5xx
      // at app start must not log the user out: the app works offline (sets queue, cached
      // catalogue) and the token is checked again on the next request anyway.
      if (isTokenRejected(error) && get().token === storedToken) {
        await secureStorage.removeItem(TOKEN_STORAGE_KEY);
        await persistUser(null);
        set({ status: "unauthenticated", token: null, user: null });
      }
    }
  },

  login: async (identifier, password) => {
    const response = await authService.login(identifier, password);
    await saveSession(response);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  loginWithGoogle: async (idToken) => {
    const response = await authService.loginWithGoogle(idToken);
    await saveSession(response);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  loginWithApple: async (input) => {
    const response = await authService.loginWithApple(input);
    await saveSession(response);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  signUpWithSocial: async (social, profile) => {
    const response = await socialLogin(social);
    await saveSession(response);
    // Token first, status after: the sign-up screen stays mounted while the profile is saved, and
    // the app opens on an already complete profile.
    set({ token: response.accessToken, user: response.user });
    await applySignUpProfile(profile);
    const user = await authService.me().catch(() => response.user);
    await persistUser(user);
    set({ status: "authenticated", user });
  },

  register: async (input) => {
    const response = await authService.register(input);
    await saveSession(response);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  logout: async () => {
    await secureStorage.removeItem(TOKEN_STORAGE_KEY);
    await persistUser(null);
    set({ status: "unauthenticated", token: null, user: null });
  },

  refreshUser: async () => {
    if (!get().token) return;
    try {
      const user = await authService.me();
      set({ user });
      await persistUser(user);
    } catch {
      // Offline or server down: keep the user we already have.
    }
  },

  setUser: (user) => {
    set({ user });
    void persistUser(user);
  },
}));

// The token lives in the store; apiClient only needs to read it on each request.
setAuthTokenProvider(() => useAuthStore.getState().token);
