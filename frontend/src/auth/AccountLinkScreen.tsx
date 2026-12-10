import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { authService } from "@/services/authService";
import { Button } from "@/components/Button";
import { AuthField, AuthIntro, AuthTextInput } from "./AuthUI";
import { AuthScreenLayout } from "./AuthScreenLayout";
import { PasswordStrengthMeter } from "./PasswordStrengthMeter";
import { accountErrorMessage } from "./accountErrors";
import { AccountLink } from "./accountLink";
import { useAuthStore } from "./useAuthStore";

type Phase = "form" | "working" | "done" | "error";

/**
 * Landing page for the links sent by e-mail (web only). Works signed in or not: confirming the
 * address refreshes the current user, resetting the password leads back to the login screen.
 */
export function AccountLinkScreen({ link, onDone }: { link: AccountLink; onDone: (afterReset: boolean) => void }) {
  return link.kind === "verify-email" ? (
    <VerifyEmailView token={link.token} onDone={() => onDone(false)} />
  ) : (
    <ResetPasswordView token={link.token} onDone={() => onDone(true)} />
  );
}

function VerifyEmailView({ token, onDone }: { token: string; onDone: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const [phase, setPhase] = useState<Phase>("working");
  const [error, setError] = useState<string | null>(null);
  // The token is single use: a second call (React strict mode runs effects twice in dev) would
  // fail with auth.token-invalid and hide the success.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    authService
      .verifyEmail(token)
      .then(async () => {
        await refreshUser();
        setPhase("done");
      })
      .catch((e) => {
        setError(accountErrorMessage(e, t));
        setPhase("error");
      });
  }, [token, refreshUser, t]);

  return (
    <AuthScreenLayout>
      {phase === "working" && (
        <View style={{ alignItems: "center", gap: spacing.md }}>
          <ActivityIndicator color={tokens.textPrimary} />
          <Text style={{ color: tokens.textSecondary }}>{t("account.verifyingEmail")}</Text>
        </View>
      )}
      {phase === "done" && (
        <>
          <Ionicons name="checkmark-circle" size={56} color={tokens.positive} />
          <AuthIntro title={t("account.emailVerifiedTitle")} description={t("account.emailVerifiedDescription")} />
        </>
      )}
      {phase === "error" && <AuthIntro title={t("account.linkInvalidTitle")} description={error ?? ""} />}
      {phase !== "working" && (
        <Button label={t("account.continueToApp")} onPress={onDone} style={{ borderRadius: radius.pill }} />
      )}
    </AuthScreenLayout>
  );
}

function ResetPasswordView({ token, onDone }: { token: string; onDone: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phase, setPhase] = useState<Phase>("form");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    if (password.length < 8) {
      setError(t("account.errors.passwordTooShort"));
      return;
    }
    if (password !== confirm) {
      setError(t("auth.errorPasswordMismatch"));
      return;
    }
    setError(null);
    setPhase("working");
    try {
      await authService.resetPassword(token, password);
      setPhase("done");
    } catch (e) {
      setError(accountErrorMessage(e, t));
      setPhase("form");
    }
  };

  if (phase === "done") {
    return (
      <AuthScreenLayout>
        <Ionicons name="checkmark-circle" size={56} color={tokens.positive} />
        <AuthIntro title={t("account.resetDoneTitle")} description={t("account.resetDoneDescription")} />
        <Button label={t("auth.login")} onPress={onDone} style={{ borderRadius: radius.pill }} />
      </AuthScreenLayout>
    );
  }

  const eye = (
    <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
      <Ionicons name={showPassword ? "eye-outline" : "eye-off-outline"} size={19} color={tokens.textSecondary} />
    </Pressable>
  );

  return (
    <AuthScreenLayout>
      <AuthIntro title={t("account.resetTitle")} description={t("account.resetDescription")} />
      <View style={{ width: "100%", gap: spacing.lg }}>
        <AuthField label={t("account.resetNewPassword")} icon="lock-closed-outline" rightAccessory={eye}>
          <AuthTextInput
            testID="reset-password"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            value={password}
            onChangeText={setPassword}
            placeholder={t("auth.passwordPlaceholder")}
          />
        </AuthField>
        <PasswordStrengthMeter password={password} />
        <AuthField label={t("auth.confirmPassword")} icon="lock-closed-outline">
          <AuthTextInput
            testID="reset-password-confirm"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            value={confirm}
            onChangeText={setConfirm}
            placeholder={t("auth.confirmPasswordPlaceholder")}
            onSubmitEditing={onSubmit}
          />
        </AuthField>
        {error && <Text style={{ color: tokens.error, fontSize: 13 }}>{error}</Text>}
      </View>
      <View style={{ width: "100%", gap: spacing.md }}>
        <Button
          label={t("account.resetSubmit")}
          onPress={onSubmit}
          disabled={phase === "working" || password.length === 0}
          loading={phase === "working"}
          style={{ borderRadius: radius.pill }}
        />
        <Pressable onPress={onDone} hitSlop={8}>
          <Text style={{ color: tokens.textSecondary, fontSize: 13, textAlign: "center" }}>{t("account.backToLogin")}</Text>
        </Pressable>
      </View>
    </AuthScreenLayout>
  );
}
