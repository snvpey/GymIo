import { apiClient } from "./apiClient";

export type Sex = "MALE" | "FEMALE";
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
}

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


export const userService = {
  getProfile: () => apiClient.get<UserProfile>("/users/me"),
  updateProfile: (input: UpdateProfileInput) => apiClient.put<UserProfile>("/users/me", input),
  recordBodyMeasurement: (input: BodyMeasurementInput) =>
    apiClient.post<BodyMeasurement>("/users/me/body-measurements", input),
  // size=200 - the backend defaults to 20 (@PageableDefault), which would silently truncate the
  // history used for the profile's weight-progression chart the same way exerciseService.search()
  // used to truncate the exercise catalog before that was fixed.
  getBodyMeasurementHistory: () => apiClient.get<Page<BodyMeasurement>>("/users/me/body-measurements?size=200"),
  // avatarUrl: null clears the avatar (reverts to the default placeholder).
  updateAvatar: (avatarUrl: string | null) => apiClient.put<UserProfile>("/users/me/avatar", { avatarUrl }),
};
