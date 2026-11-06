import React, { useState } from "react";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { ForgotPasswordScreen } from "./ForgotPasswordScreen";
import { LoginScreen } from "./LoginScreen";
import { RegisterScreen } from "./RegisterScreen";
import { WelcomeScreen } from "./WelcomeScreen";

export type AuthGateMode = "welcome" | "register" | "login" | "forgot";

/**
 * Signed-out screens. A local toggle rather than a stack navigator, so there is never a dead
 * screen left in history to go "back" to; each switch still fades.
 */
export function AuthGate({ initialMode = "welcome" }: { initialMode?: AuthGateMode }) {
  const [mode, setMode] = useState<AuthGateMode>(initialMode);
  const [forgotEmail, setForgotEmail] = useState("");

  return (
    <FadeSlideIn key={mode} style={{ flex: 1 }}>
      {mode === "welcome" && (
        <WelcomeScreen onGoToRegister={() => setMode("register")} onGoToEmailLogin={() => setMode("login")} />
      )}
      {mode === "register" && <RegisterScreen onSwitchToLogin={() => setMode("welcome")} />}
      {mode === "login" && (
        <LoginScreen
          onBack={() => setMode("welcome")}
          onGoToRegister={() => setMode("register")}
          onForgotPassword={(identifier) => {
            setForgotEmail(identifier);
            setMode("forgot");
          }}
        />
      )}
      {mode === "forgot" && <ForgotPasswordScreen initialEmail={forgotEmail} onBack={() => setMode("login")} />}
    </FadeSlideIn>
  );
}
