import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { ApiError } from "@/services/apiClient";
import { TearButton } from "@/components/motion/TearButton";
import { useAuthStore } from "./useAuthStore";
import { AuthField, AuthIntro, AuthTextInput } from "./AuthUI";
import { AuthScreenLayout } from "./AuthScreenLayout";

/** E-mail (or username) + password sign-in, with the "mot de passe oublié" entry point. */
export function LoginScreen({
  onBack,
  onForgotPassword,
  onGoToRegister,
}: {
  onBack: () => void;
  onForgotPassword: (identifier: string) => void;
  onGoToRegister: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const login = useAuthStore((state) => state.login);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failures, setFailures] = useState(0);

  const canSubmit = identifier.trim().length > 0 && password.length > 0 && !submitting;

  const onSubmit = async () => {
    if (!canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
    } catch (e) {
      setError(
        e instanceof ApiError && e.problem.errorCode === "auth.invalid-credentials"
          ? t("auth.errorInvalidCredentials")
          : t("auth.errorGeneric"),
      );
      setSubmitting(false);
      setFailures((count) => count + 1);
    }
  };

  return (
    <AuthScreenLayout onBack={onBack}>
      <AuthIntro title={t("auth.loginTitle")} description={t("auth.loginDescription")} />

      <View style={{ width: "100%", gap: spacing.lg }}>
        <AuthField label={t("account.loginIdentifier")} icon="mail-outline">
          <AuthTextInput
            testID="login-identifier"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            keyboardType="email-address"
            textContentType="username"
            value={identifier}
            onChangeText={setIdentifier}
            placeholder={t("account.loginIdentifierPlaceholder")}
            returnKeyType="next"
          />
        </AuthField>

        <AuthField
          label={t("auth.password")}
          icon="lock-closed-outline"
          rightAccessory={
            <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
              <Ionicons name={showPassword ? "eye-outline" : "eye-off-outline"} size={19} color={tokens.textSecondary} />
            </Pressable>
          }>
          <AuthTextInput
            testID="login-password"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            value={password}
            onChangeText={setPassword}
            placeholder={t("auth.passwordPlaceholder")}
            onSubmitEditing={onSubmit}
            returnKeyType="go"
          />
        </AuthField>

        <Pressable onPress={() => onForgotPassword(identifier.includes("@") ? identifier.trim() : "")} hitSlop={8}>
          <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "600", textAlign: "right" }}>
            {t("auth.forgotPassword")}
          </Text>
        </Pressable>

        {error && <Text style={{ color: tokens.error, fontSize: 13 }}>{error}</Text>}
      </View>

      <View style={{ width: "100%", gap: spacing.lg }}>
        {/* Tear-off ticket (kokonutui tear-button): drag the stub or simply tap. A failed login
            prints a fresh stub (resetSignal). */}
        <TearButton
          testID="login-submit"
          icon="log-in-outline"
          label={t("auth.login")}
          description={t("auth.loginTearHint")}
          stubLabel={t("auth.tearStub")}
          confirmedLabel={t("auth.loginDone")}
          onConfirm={onSubmit}
          disabled={!canSubmit && !submitting}
          loading={submitting}
          resetSignal={failures}
        />
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 4 }}>
          <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("auth.noAccountYet")}</Text>
          <Pressable onPress={onGoToRegister} hitSlop={8}>
            <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "700" }}>{t("auth.goToRegister")}</Text>
          </Pressable>
        </View>
      </View>
    </AuthScreenLayout>
  );
}
