import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import { authService } from "@/services/authService";

export interface GoogleSignInButtonProps {
  /** Called with the Google ID token once the user picked an account. */
  onCredential: (idToken: string) => void;
  /** Shown when Google sign-in is not available here (not configured, or still loading). */
  fallback: React.ReactNode;
  /** Native only: draws the app's own button. Without it, the fallback is shown. */
  renderButton?: (onPress: () => void) => React.ReactNode;
  /** Native only: any failure other than the user closing the Google sheet. */
  onError?: (error: unknown) => void;
}

// iOS OAuth client (Google Cloud console). Also drives the URL scheme in app.config.js, so the
// native module is only usable on iOS when this is set at build time.
const IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

/**
 * Native Google sign-in (@react-native-google-signin, needs a dev build). webClientId comes from
 * the backend (/auth/google/config, GOOGLE_CLIENT_ID on Render) so the ID token audience is the
 * same web client id the backend already checks. The web version is GoogleSignInButton.web.tsx.
 */
export function GoogleSignInButton({ onCredential, fallback, renderButton, onError }: GoogleSignInButtonProps) {
  const [ready, setReady] = useState(false);
  // A boolean, not the function: renderButton is a new closure on every parent render.
  const hasNativeButton = renderButton !== undefined;

  useEffect(() => {
    if (!hasNativeButton || (Platform.OS === "ios" && !IOS_CLIENT_ID)) return;
    let cancelled = false;
    authService
      .googleConfig()
      .then(({ clientId }) => {
        if (cancelled || !clientId) return;
        GoogleSignin.configure({ webClientId: clientId, iosClientId: IOS_CLIENT_ID });
        setReady(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hasNativeButton]);

  const signIn = async () => {
    try {
      if (Platform.OS === "android") {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }
      const response = await GoogleSignin.signIn();
      if (isSuccessResponse(response) && response.data.idToken) {
        onCredential(response.data.idToken);
      }
    } catch (error) {
      if (isErrorWithCode(error) && (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS)) {
        return;
      }
      onError?.(error);
    }
  };

  if (!ready || !renderButton) {
    return <>{fallback}</>;
  }
  return <>{renderButton(signIn)}</>;
}
