import { Platform } from "react-native";

/**
 * Thin wrapper around @kingstinct/react-native-healthkit (Nitro-Modules based, iOS-only).
 *
 * Two things make this file careful rather than a straight re-export:
 *  - HealthKit has no Android equivalent, and Nitro HybridObjects can eagerly bind their native
 *    side at module-evaluation time. So every function here checks Platform.OS first and only
 *    THEN performs a dynamic import() of the package - never a static top-level import - to make
 *    sure the native module is never even touched, let alone initialized, on Android.
 *  - HealthKit's own privacy model means an app can never directly learn whether READ access was
 *    granted or denied for a given data type, only whether a request was already made
 *    (see AuthorizationRequestStatus). requestHealthKitAuthorization() below can therefore only
 *    ever report that the OS permission sheet was shown, never "granted" - the UI built on top of
 *    this (ProfileHealthScreen) says so honestly instead of implying success.
 *
 * Real Apple Health sync also needs the app to run outside Expo Go (see expo-dev-client in
 * package.json and eas.json) and, since the simulator's Health app has no real user data, a
 * physical iPhone - both are called out in ARCHITECTURE.md rather than glossed over here.
 */

type HealthKitModule = typeof import("@kingstinct/react-native-healthkit");

export const isHealthKitPlatform = Platform.OS === "ios";

async function loadHealthKit(): Promise<HealthKitModule | null> {
  if (!isHealthKitPlatform) {
    return null;
  }
  return import("@kingstinct/react-native-healthkit");
}

/** false on Android, and on iOS whenever HealthKit itself reports no health store is available. */
export async function isHealthKitAvailable(): Promise<boolean> {
  const healthKit = await loadHealthKit();
  if (!healthKit) {
    return false;
  }
  try {
    return await healthKit.isHealthDataAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Shows the native HealthKit permission sheet for the two read scopes this app uses (steps and
 * body weight). Resolves to whether the request itself completed, not whether access was granted
 * - HealthKit never tells a reading app that.
 */
export async function requestHealthKitAuthorization(): Promise<boolean> {
  const healthKit = await loadHealthKit();
  if (!healthKit) {
    return false;
  }
  return healthKit.requestAuthorization({
    toRead: ["HKQuantityTypeIdentifierStepCount", "HKQuantityTypeIdentifierBodyMass"],
  });
}

export interface HealthKitStepSample {
  steps: number;
  recordedAt: string;
}

/** Most recent step-count sample HealthKit has (usually "today so far"), or null if unavailable/denied. */
export async function getLatestStepCount(): Promise<HealthKitStepSample | null> {
  const healthKit = await loadHealthKit();
  if (!healthKit) {
    return null;
  }
  const sample = await healthKit.getMostRecentQuantitySample("HKQuantityTypeIdentifierStepCount", "count");
  if (!sample) {
    return null;
  }
  return { steps: Math.round(sample.quantity), recordedAt: sample.endDate.toISOString() };
}

export interface HealthKitWeightSample {
  weightKg: number;
  measuredAt: string;
}

/** Most recent body-mass sample HealthKit has, or null if unavailable/denied/never recorded. */
export async function getLatestBodyMassKg(): Promise<HealthKitWeightSample | null> {
  const healthKit = await loadHealthKit();
  if (!healthKit) {
    return null;
  }
  const sample = await healthKit.getMostRecentQuantitySample("HKQuantityTypeIdentifierBodyMass", "kg");
  if (!sample) {
    return null;
  }
  return { weightKg: sample.quantity, measuredAt: sample.endDate.toISOString() };
}
