import type { SessionGoals } from "@/goals/sessionGoals";
import { apiClient } from "./apiClient";
import { resolveOptionalMediaUrl } from "./mediaService";

/**
 * Answer to "Quel sexe correspond le mieux à ton corps ?" (GYM-154). NOT_SPECIFIED is the explicit
 * "Je préfère ne pas préciser", null means never answered: both use the neutral defaults.
 */
export type Sex = "MALE" | "FEMALE" | "NOT_SPECIFIED";
export type ExperienceLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  sex: Sex | null;
  declaredLevel: ExperienceLevel | null;
  calculatedLevel: ExperienceLevel | null;
  latestWeightKg: number | null;
  latestHeightCm: number | null;
  avatarUrl: string | null;
  /** GYM-218: short public text of the profile, null when not written. Absent on older backends. */
  bio?: string | null;
}

/** GYM-218: same limits as the backend (users.bio). */
export const BIO_MAX_LENGTH = 160;
export const BIO_MAX_LINES = 4;

export interface UpdateProfileInput {
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  sex: Sex | null;
  declaredLevel: ExperienceLevel | null;
}

export interface BodyMeasurement {
  id: string;
  measuredAt: string;
  weightKg: number | null;
  heightCm: number | null;
  armCircumferenceCm: number | null;
  waistCircumferenceCm: number | null;
}

export interface BodyMeasurementInput {
  weightKg?: number | null;
  heightCm?: number | null;
  armCircumferenceCm?: number | null;
  waistCircumferenceCm?: number | null;
  // Optional real sample date - lets an Apple Health import (see healthKitService.ts) carry its
  // actual measurement date instead of being recorded as "now". Backend already accepted this
  // (BodyMeasurementRequest.measuredAt) before the frontend had any use for it.
  measuredAt?: string | null;
}

interface Page<T> {
  content: T[];
}


// The avatar URL is a relative signed path (KAN-107) - make it absolute for <Image>.
function withResolvedAvatar(profile: UserProfile): UserProfile {
  return { ...profile, avatarUrl: resolveOptionalMediaUrl(profile.avatarUrl) };
}

export const userService = {
  // GYM-212: sessions per week, month and year, each optional.
  getSessionGoals: () => apiClient.get<SessionGoals>("/users/me/goals"),
  updateSessionGoals: (goals: SessionGoals) => apiClient.put<SessionGoals>("/users/me/goals", goals),
  getProfile: () => apiClient.get<UserProfile>("/users/me").then(withResolvedAvatar),
  updateProfile: (input: UpdateProfileInput) => apiClient.put<UserProfile>("/users/me", input).then(withResolvedAvatar),
  recordBodyMeasurement: (input: BodyMeasurementInput) =>
    apiClient.post<BodyMeasurement>("/users/me/body-measurements", input),
  // size=200 - the backend defaults to 20 (@PageableDefault), which would silently truncate the
  // history used for the profile's weight-progression chart the same way exerciseService.search()
  // used to truncate the exercise catalog before that was fixed.
  // Explicit user decision only (offered after revoking the BODY_DATA consent), never silent.
  deleteAllBodyMeasurements: () => apiClient.delete<void>("/users/me/body-measurements"),
  getBodyMeasurementHistory: () => apiClient.get<Page<BodyMeasurement>>("/users/me/body-measurements?size=200"),
  // avatarUrl: null clears the avatar (reverts to the default placeholder).
  updateAvatar: (avatarUrl: string | null) =>
    apiClient.put<UserProfile>("/users/me/avatar", { avatarUrl }).then(withResolvedAvatar),
  /** GYM-218: blank removes the bio. */
  updateBio: (bio: string) => apiClient.put<UserProfile>("/users/me/bio", { bio }).then(withResolvedAvatar),
};
