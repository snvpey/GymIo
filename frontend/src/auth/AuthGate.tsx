import React, { useState } from "react";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { RegisterScreen } from "./RegisterScreen";
import { WelcomeScreen } from "./WelcomeScreen";

export type AuthGateMode = "welcome" | "register";

/**
 * Signed-out screens. A local toggle rather than a stack navigator, so there is never a dead
 * screen left in history to go "back" to; each switch still fades. Sign-in is Apple or Google
 * only (no e-mail + password), both on the welcome screen and at the end of the sign-up.
 */
export function AuthGate({ initialMode = "welcome" }: { initialMode?: AuthGateMode }) {
  const [mode, setMode] = useState<AuthGateMode>(initialMode);

  return (
    <FadeSlideIn key={mode} style={{ flex: 1 }}>
      {mode === "welcome" && <WelcomeScreen onGoToRegister={() => setMode("register")} />}
      {mode === "register" && <RegisterScreen onSwitchToLogin={() => setMode("welcome")} />}
    </FadeSlideIn>
  );
}
