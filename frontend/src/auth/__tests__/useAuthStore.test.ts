// KAN-102: auth store. Session restore, login/register/logout, and the offline-first rule: only a
// 401/403 on /auth/me ends the session, a network error at app start keeps the user logged in.
jest.mock("@/utils/secureStorage", () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => void store.set(key, value)),
      removeItem: jest.fn(async (key: string) => void store.delete(key)),
      __store: store,
    },
  };
});
jest.mock("@/services/authService", () => ({
  authService: { me: jest.fn(), login: jest.fn(), register: jest.fn(), loginWithGoogle: jest.fn(), loginWithApple: jest.fn() },
}));
jest.mock("@/services/userService", () => ({
  userService: { updateProfile: jest.fn(async () => ({})), recordBodyMeasurement: jest.fn(async () => ({})) },
}));
jest.mock("@/services/privacyService", () => ({
  BODY_DATA_CONSENT: "BODY_DATA",
  privacyService: { updateConsent: jest.fn(async () => ({})) },
}));

import { secureStorage } from "@/utils/secureStorage";
import { authService } from "@/services/authService";
import { userService } from "@/services/userService";
import { privacyService } from "@/services/privacyService";
import { ApiError } from "@/services/apiClient";
import { isTokenRejected, useAuthStore } from "../useAuthStore";

const TOKEN_KEY = "gymio.auth.token";
const USER_KEY = "gymio.auth.user";
const storage = (secureStorage as unknown as { __store: Map<string, string> }).__store;
const me = authService.me as jest.Mock;
const login = authService.login as jest.Mock;
const register = authService.register as jest.Mock;
const USER = { id: "u1", email: "a@example.com", displayName: "Alice" };

describe("useAuthStore", () => {
  beforeEach(() => {
    storage.clear();
    jest.clearAllMocks();
    useAuthStore.setState({ status: "restoring", token: null, user: null });
  });

  it("restoreSession without a stored token ends unauthenticated without calling the API", async () => {
    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState().status).toBe("unauthenticated");
    expect(me).not.toHaveBeenCalled();
  });

  it("restoreSession with a valid token is authenticated", async () => {
    storage.set(TOKEN_KEY, "stored-token");
    me.mockResolvedValue(USER);

    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", token: "stored-token", user: USER });
  });

  it("restoreSession opens the app with the cached user before /auth/me answers", async () => {
    storage.set(TOKEN_KEY, "stored-token");
    storage.set(USER_KEY, JSON.stringify(USER));
    let answer: (user: unknown) => void = () => {};
    me.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const restoring = useAuthStore.getState().restoreSession();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", token: "stored-token", user: USER });

    const fresh = { ...USER, displayName: "Alice B" };
    answer(fresh);
    await restoring;
    expect(useAuthStore.getState().user).toEqual(fresh);
    expect(JSON.parse(storage.get(USER_KEY) ?? "null")).toEqual(fresh);
  });

  it.each([401, 403])("restoreSession drops the token when /auth/me answers %i", async (status) => {
    storage.set(TOKEN_KEY, "expired-token");
    me.mockRejectedValue(new ApiError({ status }));

    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState()).toMatchObject({ status: "unauthenticated", token: null, user: null });
    expect(storage.has(TOKEN_KEY)).toBe(false);
    expect(storage.has(USER_KEY)).toBe(false);
  });

  it("signUpWithSocial signs in with Google, saves the profile, then authenticates", async () => {
    (authService.loginWithGoogle as jest.Mock).mockResolvedValue({ accessToken: "g-token", user: USER });
    me.mockResolvedValue(USER);
    useAuthStore.setState({ status: "unauthenticated" });

    await useAuthStore.getState().signUpWithSocial(
      { provider: "google", idToken: "id-token" },
      {
        displayName: "alice",
        firstName: "Alice",
        lastName: "B",
        sex: null,
        birthDate: null,
        declaredLevel: "BEGINNER",
        weightKg: 60,
        heightCm: 170,
        bodyDataConsent: true,
      },
    );

    expect(storage.get(TOKEN_KEY)).toBe("g-token");
    expect(userService.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ displayName: "alice", declaredLevel: "BEGINNER" }));
    expect(privacyService.updateConsent).toHaveBeenCalledWith("BODY_DATA", true);
    expect(userService.recordBodyMeasurement).toHaveBeenCalledWith({ weightKg: 60, heightCm: 170 });
    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", token: "g-token" });
  });

  it("signUpWithSocial without the body data consent never sends the measurements", async () => {
    (authService.loginWithGoogle as jest.Mock).mockResolvedValue({ accessToken: "g-token", user: USER });
    me.mockResolvedValue(USER);

    await useAuthStore.getState().signUpWithSocial(
      { provider: "google", idToken: "id-token" },
      {
        displayName: "alice",
        firstName: null,
        lastName: null,
        sex: null,
        birthDate: null,
        declaredLevel: null,
        weightKg: null,
        heightCm: null,
        bodyDataConsent: false,
      },
    );

    expect(privacyService.updateConsent).not.toHaveBeenCalled();
    expect(userService.recordBodyMeasurement).not.toHaveBeenCalled();
  });

  it("restoreSession keeps the session when the backend is unreachable", async () => {
    storage.set(TOKEN_KEY, "stored-token");
    me.mockRejectedValue(new TypeError("Network request failed"));

    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", token: "stored-token" });
    expect(storage.get(TOKEN_KEY)).toBe("stored-token");
  });

  it("restoreSession keeps the session on a server error", async () => {
    storage.set(TOKEN_KEY, "stored-token");
    me.mockRejectedValue(new ApiError({ status: 503 }));

    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState().status).toBe("authenticated");
  });

  it("login stores the token and authenticates", async () => {
    login.mockResolvedValue({ accessToken: "new-token", user: USER });

    await useAuthStore.getState().login("alice", "password123");

    expect(login).toHaveBeenCalledWith("alice", "password123");
    expect(storage.get(TOKEN_KEY)).toBe("new-token");
    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", token: "new-token", user: USER });
  });

  it("a failed login stores nothing and stays unauthenticated", async () => {
    useAuthStore.setState({ status: "unauthenticated" });
    login.mockRejectedValue(new ApiError({ status: 401 }));

    await expect(useAuthStore.getState().login("alice", "wrong")).rejects.toBeInstanceOf(ApiError);

    expect(storage.has(TOKEN_KEY)).toBe(false);
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it("register stores the token and authenticates", async () => {
    register.mockResolvedValue({ accessToken: "reg-token", user: USER });

    await useAuthStore.getState().register({ email: "a@example.com" } as never);

    expect(storage.get(TOKEN_KEY)).toBe("reg-token");
    expect(useAuthStore.getState().status).toBe("authenticated");
  });

  it("logout clears the token and the user", async () => {
    storage.set(TOKEN_KEY, "token");
    useAuthStore.setState({ status: "authenticated", token: "token", user: USER as never });

    await useAuthStore.getState().logout();

    expect(storage.has(TOKEN_KEY)).toBe(false);
    expect(useAuthStore.getState()).toMatchObject({ status: "unauthenticated", token: null, user: null });
  });

  it("isTokenRejected only matches 401 and 403 API errors", () => {
    expect(isTokenRejected(new ApiError({ status: 401 }))).toBe(true);
    expect(isTokenRejected(new ApiError({ status: 403 }))).toBe(true);
    expect(isTokenRejected(new ApiError({ status: 500 }))).toBe(false);
    expect(isTokenRejected(new TypeError("offline"))).toBe(false);
  });

  it("refreshUser replaces the user and keeps it when the request fails", async () => {
    useAuthStore.setState({ status: "authenticated", token: "t", user: USER });
    me.mockResolvedValueOnce({ ...USER, emailVerified: true });

    await useAuthStore.getState().refreshUser();
    expect(useAuthStore.getState().user).toEqual({ ...USER, emailVerified: true });

    me.mockRejectedValueOnce(new Error("offline"));
    await useAuthStore.getState().refreshUser();
    expect(useAuthStore.getState().user).toEqual({ ...USER, emailVerified: true });
  });

  it("refreshUser does nothing without a token", async () => {
    await useAuthStore.getState().refreshUser();
    expect(me).not.toHaveBeenCalled();
  });

  it("loginWithGoogle stores the token and authenticates", async () => {
    (authService.loginWithGoogle as jest.Mock).mockResolvedValueOnce({ accessToken: "g-token", user: USER });

    await useAuthStore.getState().loginWithGoogle("google-id-token");

    expect(authService.loginWithGoogle).toHaveBeenCalledWith("google-id-token");
    expect(storage.get(TOKEN_KEY)).toBe("g-token");
    expect(useAuthStore.getState().status).toBe("authenticated");
  });
});
