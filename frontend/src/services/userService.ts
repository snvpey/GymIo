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
}

interface Page<T> {
  content: T[];
}

export interface UserPreferences {
  betaFeaturesEnabled: boolean;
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
  getPreferences: () => apiClient.get<UserPreferences>("/users/me/preferences"),
  updatePreferences: (input: UserPreferences) => apiClient.put<UserPreferences>("/users/me/preferences", input),
  // avatarUrl: null clears the avatar (reverts to the default placeholder).
  updateAvatar: (avatarUrl: string | null) => apiClient.put<UserProfile>("/users/me/avatar", { avatarUrl }),
};
