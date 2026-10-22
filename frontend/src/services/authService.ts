import { apiClient } from "./apiClient";
import { Sex } from "./userService";

export type UserRole = "USER" | "ADMIN";

export interface UserSummary {
  id: string;
  email: string;
  displayName: string;
  /** KAN-32. Display/navigation hint only: access control is enforced by the backend. */
  role?: UserRole;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: UserSummary;
}

export type ExperienceLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  displayName: string;
  sex: Sex | null;
  birthDate: string | null;
  weightKg: number | null;
  heightCm: number | null;
  declaredLevel: ExperienceLevel | null;
  phoneNumber: string | null;
  // Required true by the backend whenever weightKg or heightCm is sent (BODY_DATA consent, KAN-106).
  bodyDataConsent: boolean;
}

export interface AvailabilityResult {
  available: boolean;
}

export const authService = {
  register: (input: RegisterInput) => apiClient.post<AuthResponse>("/auth/register", input),
  login: (identifier: string, password: string) =>
    apiClient.post<AuthResponse>("/auth/login", { identifier, password }),
  me: () => apiClient.get<UserSummary>("/auth/me"),
  checkEmailAvailability: (email: string) =>
    apiClient.get<AvailabilityResult>(`/auth/availability/email?value=${encodeURIComponent(email)}`),
  checkDisplayNameAvailability: (displayName: string) =>
    apiClient.get<AvailabilityResult>(`/auth/availability/display-name?value=${encodeURIComponent(displayName)}`),
};
