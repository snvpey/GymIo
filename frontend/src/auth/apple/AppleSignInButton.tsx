import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import type { AppleCredentialInput } from "@/services/authService";

export interface AppleSignInButtonProps {
  onCredential: (credential: AppleCredentialInput) => void;
  /** Draws the app's own pill button (custom buttons are allowed if they follow Apple's HIG). */
  renderButton: (onPress: () => void) => React.ReactNode;
  /** Any failure other than the user closing the Apple sheet. */
  onError?: (error: unknown) => void;
}

/**
 * Sign in with Apple, iOS only (renders nothing elsewhere). Apple gives the name and e-mail only
 * on the first authorization, so the name is forwarded right away for the backend to save.
 */
export function AppleSignInButton({ onCredential, renderButton, onError }: AppleSignInButtonProps) {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    AppleAuthentication.isAvailableAsync()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, []);

  const signIn = async () => {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        onError?.(new Error("Apple did not return an identity token"));
        return;
      }
      onCredential({
        idToken: credential.identityToken,
        authorizationCode: credential.authorizationCode ?? null,
        firstName: credential.fullName?.givenName ?? null,
        lastName: credential.fullName?.familyName ?? null,
      });
    } catch (error) {
      if ((error as { code?: string } | null)?.code === "ERR_REQUEST_CANCELED") {
        return;
      }
      onError?.(error);
    }
  };

  if (!available) {
    return null;
  }
  return <>{renderButton(signIn)}</>;
}
