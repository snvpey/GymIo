import React from "react";

export interface GoogleSignInButtonProps {
  /** Called with the Google ID token ("credential") once the user picked an account. */
  onCredential: (idToken: string) => void;
  /** Shown when Google sign-in is not available here (native app, or not configured). */
  fallback: React.ReactNode;
}

/**
 * Native: Google sign-in needs a native SDK (dev build), not wired yet, so the fallback (the
 * "bientôt disponible" pill) is shown. The web version is GoogleSignInButton.web.tsx.
 */
export function GoogleSignInButton({ fallback }: GoogleSignInButtonProps) {
  return <>{fallback}</>;
}
