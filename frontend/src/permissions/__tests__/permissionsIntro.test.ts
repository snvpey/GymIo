import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

jest.mock("expo-image-picker", () => ({
  getMediaLibraryPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  getCameraPermissionsAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

jest.mock("@/services/healthKitService", () => ({
  isHealthKitPlatform: true,
  isHealthKitAvailable: jest.fn(),
  requestHealthKitAuthorization: jest.fn(),
}));

import * as ImagePicker from "expo-image-picker";
import { isHealthKitAvailable, requestHealthKitAuthorization } from "@/services/healthKitService";
import {
  PERMISSIONS_INTRO_STORAGE_KEY,
  loadPermissionsIntroState,
  requestAllPermissions,
  skipPermissionsIntro,
} from "../permissionsIntro";

const perm = (granted: boolean, canAskAgain = true) => ({ granted, canAskAgain }) as unknown as ImagePicker.PermissionResponse;

const getLibrary = jest.mocked(ImagePicker.getMediaLibraryPermissionsAsync);
const requestLibrary = jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync);
const getCamera = jest.mocked(ImagePicker.getCameraPermissionsAsync);
const requestCamera = jest.mocked(ImagePicker.requestCameraPermissionsAsync);
const healthAvailable = jest.mocked(isHealthKitAvailable);
const requestHealth = jest.mocked(requestHealthKitAuthorization);

describe("permissionsIntro (GYM-160)", () => {
  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
    healthAvailable.mockResolvedValue(true);
    requestHealth.mockResolvedValue(true);
    getLibrary.mockResolvedValue(perm(false));
    getCamera.mockResolvedValue(perm(false));
  });

  it("shows the intro until it has been answered once", async () => {
    expect((await loadPermissionsIntroState()).done).toBe(false);
    await skipPermissionsIntro();
    expect(await loadPermissionsIntroState()).toEqual({ done: true, health: "skipped", photos: "skipped", camera: "skipped" });
    expect(requestLibrary).not.toHaveBeenCalled();
    expect(requestHealth).not.toHaveBeenCalled();
  });

  it("chains Health, Photos then Camera and stores each outcome", async () => {
    const order: string[] = [];
    requestHealth.mockImplementation(async () => (order.push("health"), true));
    requestLibrary.mockImplementation(async () => (order.push("photos"), perm(true)));
    requestCamera.mockImplementation(async () => (order.push("camera"), perm(false)));

    const state = await requestAllPermissions();

    expect(order).toEqual(["health", "photos", "camera"]);
    expect(state).toEqual({ done: true, health: "asked", photos: "granted", camera: "denied" });
    expect(JSON.parse(mockStore.get(PERMISSIONS_INTRO_STORAGE_KEY) ?? "{}")).toEqual(state);
  });

  it("does not show a system prompt again for a permission already answered", async () => {
    getLibrary.mockResolvedValue(perm(true));
    getCamera.mockResolvedValue(perm(false, false));

    const state = await requestAllPermissions();

    expect(requestLibrary).not.toHaveBeenCalled();
    expect(requestCamera).not.toHaveBeenCalled();
    expect(state.photos).toBe("granted");
    expect(state.camera).toBe("denied");
  });

  it("skips Health when Apple Santé is not available, and never throws", async () => {
    healthAvailable.mockResolvedValue(false);
    requestLibrary.mockRejectedValue(new Error("native module missing"));
    requestCamera.mockResolvedValue(perm(true));

    const state = await requestAllPermissions();

    expect(requestHealth).not.toHaveBeenCalled();
    expect(state).toEqual({ done: true, health: "unavailable", photos: "unavailable", camera: "granted" });
  });

  it("treats unreadable storage as not answered yet", async () => {
    mockStore.set(PERMISSIONS_INTRO_STORAGE_KEY, "{oops");
    expect((await loadPermissionsIntroState()).done).toBe(false);
  });
});
