import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { isHealthKitAvailable, requestHealthKitAuthorization } from "@/services/healthKitService";

/**
 * GYM-160: right after login (or the end of the onboarding), one intro screen explains the three
 * permissions GymIo uses, then the system prompts follow one after the other. Shown once per
 * device: the outcome is stored so the screen and the prompts never come back on the next launch.
 *
 * A refusal blocks nothing (App Store 5.1.1): the feature that needs the permission shows a link to
 * the phone's Settings instead (see SettingsLink).
 *
 * Health: HealthKit never tells a reading app whether read access was granted, only that the sheet
 * was shown, so its status is "asked" rather than granted/denied. Asking here does not record the
 * HEALTH_DATA consent: that still happens on Profil > Apple Santé, the only place that reads data.
 */

export type PermissionStatus = "granted" | "denied" | "asked" | "unavailable" | "skipped";

export interface PermissionsIntroState {
  /** The intro was shown and answered (Continuer or Plus tard): never show it again on this device. */
  done: boolean;
  health: PermissionStatus;
  photos: PermissionStatus;
  camera: PermissionStatus;
}

export const PERMISSIONS_INTRO_STORAGE_KEY = "gymio.permissionsIntro.v1";

const NOT_DONE: PermissionsIntroState = { done: false, health: "skipped", photos: "skipped", camera: "skipped" };

export async function loadPermissionsIntroState(): Promise<PermissionsIntroState> {
  try {
    const raw = await AsyncStorage.getItem(PERMISSIONS_INTRO_STORAGE_KEY);
    if (!raw) return NOT_DONE;
    const parsed = JSON.parse(raw) as Partial<PermissionsIntroState>;
    return { ...NOT_DONE, ...parsed, done: parsed.done === true };
  } catch {
    // Unreadable storage: better to show the intro once more than to crash the gate.
    return NOT_DONE;
  }
}

async function save(state: PermissionsIntroState): Promise<PermissionsIntroState> {
  try {
    await AsyncStorage.setItem(PERMISSIONS_INTRO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Not stored: the intro may show again next launch, the app still works.
  }
  return state;
}

async function askHealth(): Promise<PermissionStatus> {
  try {
    if (!(await isHealthKitAvailable())) return "unavailable";
    return (await requestHealthKitAuthorization()) ? "asked" : "unavailable";
  } catch {
    return "unavailable";
  }
}

async function askOrKeep(
  get: () => Promise<ImagePicker.PermissionResponse>,
  request: () => Promise<ImagePicker.PermissionResponse>,
): Promise<PermissionStatus> {
  try {
    const current = await get();
    // Already answered once (here or from a picker): no need to show the system prompt again.
    if (current.granted) return "granted";
    if (!current.canAskAgain) return "denied";
    return (await request()).granted ? "granted" : "denied";
  } catch {
    return "unavailable";
  }
}

/** "Continuer": the system prompts one after the other (Health, then Photos, then Camera). */
export async function requestAllPermissions(): Promise<PermissionsIntroState> {
  const health = await askHealth();
  const photos = await askOrKeep(ImagePicker.getMediaLibraryPermissionsAsync, ImagePicker.requestMediaLibraryPermissionsAsync);
  const camera = await askOrKeep(ImagePicker.getCameraPermissionsAsync, ImagePicker.requestCameraPermissionsAsync);
  return save({ done: true, health, photos, camera });
}

/** "Plus tard": nothing is asked now, each feature will ask when it is first used. */
export async function skipPermissionsIntro(): Promise<PermissionsIntroState> {
  return save({ done: true, health: "skipped", photos: "skipped", camera: "skipped" });
}
