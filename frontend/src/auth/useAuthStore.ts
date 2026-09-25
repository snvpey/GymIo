import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { setAuthTokenProvider } from "@/services/apiClient";
import { authService, RegisterInput, UserSummary } from "@/services/authService";

const TOKEN_STORAGE_KEY = "gymio.auth.token";

export type AuthStatus = "restoring" | "authenticated" | "unauthenticated";

interface AuthState {
  status: AuthStatus;
  token: string | null;
  user: UserSummary | null;
  restoreSession: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: "restoring",
  token: null,
  user: null,

  restoreSession: async () => {
    const storedToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);

    if (!storedToken) {
      set({ status: "unauthenticated" });
      return;
    }

    set({ token: storedToken });

    try {
      const user = await authService.me();
      set({ status: "authenticated", user });
    } catch {
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
      set({ status: "unauthenticated", token: null, user: null });
    }
  },

  login: async (identifier, password) => {
    const response = await authService.login(identifier, password);
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, response.accessToken);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  register: async (input) => {
    const response = await authService.register(input);
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, response.accessToken);
    set({ status: "authenticated", token: response.accessToken, user: response.user });
  },

  logout: async () => {
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
    set({ status: "unauthenticated", token: null, user: null });
  },
}));

// The token lives in the store; apiClient only needs to read it on each request.
setAuthTokenProvider(() => useAuthStore.getState().token);
