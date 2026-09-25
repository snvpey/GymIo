import React, { useState } from "react";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { LoginScreen } from "./LoginScreen";
import { RegisterScreen } from "./RegisterScreen";

/**
 * Only two screens (login/register) with no other auth-stack navigation
 * needs — a local toggle avoids pulling in a stack-navigator dependency
 * (@react-navigation/native-stack IS installed elsewhere, but a real stack
 * push/pop would leave a dead screen in history to go "back" to — this
 * still fades between the two rather than swapping instantly).
 */
export function AuthGate() {
  const [mode, setMode] = useState<"login" | "register">("login");

  return (
    <FadeSlideIn key={mode} style={{ flex: 1 }}>
      {mode === "login" ? (
        <LoginScreen onSwitchToRegister={() => setMode("register")} />
      ) : (
        <RegisterScreen onSwitchToLogin={() => setMode("login")} />
      )}
    </FadeSlideIn>
  );
}
