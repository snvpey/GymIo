import { secureStorage } from "@/utils/secureStorage";
import { create } from "zustand";
import { ApiError, setAuthTokenProvider } from "@/services/apiClient";
import { AppleCredentialInput, authService, RegisterInput, UserSummary } from "@/services/authService";

const TOKEN_STORAGE_KEY = "gymio.auth.token";

/** 401/403 from the backend: the stored token is invalid, expired or belongs to a deleted account. */
export function isTokenRejected(error: unknown): boolean {
  return error instanceof ApiError && (error.problem.status === 401 || error.problem.status === 403);
}

export type AuthStatus = "restoring" | "authenticated" | "unauthenticated";

interface AuthState {
  status: AuthStatus;
  token: string | null;
  user: UserSummary | null;
  restoreSession: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  loginWithApple: (input: AppleCredentialInput) => Promise<void>;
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
    const storedToken = await secureStorage.getItem(TOKEN_STORAGE_KEY);

    if (!storedToken) {
      set({ status: "unauthenticated" });
      return;
    }

    set({ token: storedToken });

    try {
      const user = await authService.me();
      set({ status: "authenticated", user });
    } catch (error) {
      // Only an explicit refusal of the token ends the session. No network, a timeout or a 5xx
      // at app start must not log the user out: the app works offline (sets queue, cached
      // catalogue) and the token is checked again on the next request anyway.
      if (isTokenRejected(error)) {
        await secureStorage.removeItem(TOKEN_STORAGE_KEY);
        set({ status: "unauthenticated", token: null, user: null });
        return;
      }
      set({ status: "authenticated" });
    }
  },

  login: async (identifier, password) => {
    const response = await authService.login(identifier, password);
    await secureStorage.setItem(TOKEN_STORAGE_KEY, response.accessToken);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  loginWithGoogle: async (idToken) => {
    const response = await authService.loginWithGoogle(idToken);
    await secureStorage.setItem(TOKEN_STORAGE_KEY, response.accessToken);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  loginWithApple: async (input) => {
    const response = await authService.loginWithApple(input);
    await secureStorage.setItem(TOKEN_STORAGE_KEY, response.accessToken);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  register: async (input) => {
    const response = await authService.register(input);
    await secureStorage.setItem(TOKEN_STORAGE_KEY, response.accessToken);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  logout: async () => {
    await secureStorage.removeItem(TOKEN_STORAGE_KEY);
    set({ status: "unauthenticated", token: null, user: null });
  },

  refreshUser: async () => {
    if (!get().token) return;
    try {
      const user = await authService.me();
      set({ user });
    } catch {
      // Offline or server down: keep the user we already have.
    }
  },

  setUser: (user) => set({ user }),
}));

// The token lives in the store; apiClient only needs to read it on each request.
setAuthTokenProvider(() => useAuthStore.getState().token);
