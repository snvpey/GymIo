import { apiClient } from "./apiClient";
import { Sex } from "./userService";

export type UserRole = "USER" | "ADMIN";

export interface UserSummary {
  id: string;
  email: string;
  displayName: string;
  /** KAN-32. Display/navigation hint only: access control is enforced by the backend. */
  role?: UserRole;
  /** False until the link sent by e-mail has been clicked. The app stays usable meanwhile. */
  emailVerified?: boolean;
  phoneNumber?: string | null;
  /** True once the current phone number was confirmed with an SMS code. */
  phoneVerified?: boolean;
  /** Linked to Google or Apple: account deletion is confirmed with "SUPPRIMER", not the password. */
  socialLogin?: boolean;
  /**
   * False for an account just created by Apple or Google, until the onboarding is finished
   * (GYM-161): the app then shows only the onboarding. Undefined (older backend, cached user)
   * counts as complete.
   */
  profileComplete?: boolean;
}

/** What the iOS app gets from Sign in with Apple. Names are only sent on the first authorization. */
export interface AppleCredentialInput {
  idToken: string;
  authorizationCode: string | null;
  firstName: string | null;
  lastName: string | null;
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
  /** End of the onboarding after an Apple or Google sign-up (GYM-161). */
  completeProfile: () => apiClient.post<UserSummary>("/auth/me/profile-complete", {}),
  checkEmailAvailability: (email: string) =>
    apiClient.get<AvailabilityResult>(`/auth/availability/email?value=${encodeURIComponent(email)}`),
  checkDisplayNameAvailability: (displayName: string) =>
    apiClient.get<AvailabilityResult>(`/auth/availability/display-name?value=${encodeURIComponent(displayName)}`),
  /** Public: token comes from the link in the confirmation e-mail. */
  verifyEmail: (token: string) => apiClient.post<void>("/auth/email/verify", { token }),
  resendEmailVerification: () => apiClient.post<void>("/auth/email/resend", {}),
  /** Public. Always succeeds, whether the address has an account or not. */
  forgotPassword: (email: string) => apiClient.post<void>("/auth/password/forgot", { email }),
  /** Public: token comes from the link in the reset e-mail. */
  resetPassword: (token: string, newPassword: string) =>
    apiClient.post<void>("/auth/password/reset", { token, newPassword }),
  /** Sends an SMS code. Without phoneNumber, the code goes to the number already on the account. */
  sendPhoneCode: (phoneNumber?: string) =>
    apiClient.post<void>("/auth/phone/send-code", phoneNumber ? { phoneNumber } : {}),
  verifyPhone: (code: string) => apiClient.post<UserSummary>("/auth/phone/verify", { code }),
  /** KAN-30. clientId is null when Google sign-in is not configured on the backend. */
  googleConfig: () => apiClient.get<{ clientId: string | null }>("/auth/google/config"),
  /** idToken = the "credential" returned by Google Identity Services. */
  loginWithGoogle: (idToken: string) => apiClient.post<AuthResponse>("/auth/google", { idToken }),
  /** iOS only (expo-apple-authentication). */
  loginWithApple: (input: AppleCredentialInput) => apiClient.post<AuthResponse>("/auth/apple", input),
};
