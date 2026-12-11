import React from "react";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { WelcomeScreen } from "./WelcomeScreen";

/**
 * Signed-out screen. Apple or Google only (no e-mail + password), one button per provider: a new
 * account is created on the spot and completes its profile in the onboarding once signed in
 * (GYM-161), so there is no separate sign-up screen any more.
 */
export function AuthGate() {
  return (
    <FadeSlideIn style={{ flex: 1 }}>
      <WelcomeScreen />
    </FadeSlideIn>
  );
}
