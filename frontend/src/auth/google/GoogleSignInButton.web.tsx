import type { GoogleSignInButtonProps } from "./GoogleSignInButton";

/**
 * Web: nothing shown. GymIo ships as an iOS app only (the web version was dropped, GYM-120); the
 * Expo web build is kept only for the Playwright tests, which do not sign in with Google.
 */
export function GoogleSignInButton(_props: GoogleSignInButtonProps) {
  return null;
}
