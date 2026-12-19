import type { TFunction } from "i18next";
import { ApiError } from "@/services/apiClient";

// Backend errorCode (PhoneVerificationService, Google sign-in) -> i18n key.
const MESSAGE_KEYS: Record<string, string> = {
  "auth.phone-invalid": "account.errors.phoneInvalid",
  "auth.phone-missing": "account.errors.phoneMissing",
  "auth.phone-code-too-soon": "account.errors.phoneCodeTooSoon",
  "auth.phone-code-invalid": "account.errors.phoneCodeInvalid",
  "auth.sms-unavailable": "account.errors.smsUnavailable",
  "auth.sms-send-failed": "account.errors.smsSendFailed",
  "auth.google-invalid": "account.errors.googleInvalid",
  "auth.google-disabled": "account.errors.googleDisabled",
  "auth.email-already-used": "account.errors.googleEmailUsed",
};

/** User-facing message for an error thrown by the account endpoints. */
export function accountErrorMessage(error: unknown, t: TFunction): string {
  const code = error instanceof ApiError ? error.problem.errorCode : undefined;
  const key = code ? MESSAGE_KEYS[code] : undefined;
  return key ? t(key) : t("auth.errorGeneric");
}
