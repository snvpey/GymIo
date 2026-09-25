import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { ApiError } from "@/services/apiClient";
import { Button } from "@/components/Button";
import { useAuthStore } from "./useAuthStore";
import { AuthField, AuthIntro, AuthMonogram, AuthTextInput } from "./AuthUI";

/** Login screen — matches Figma "login page" canvas, frame 77:84 ("Connexion Gymio"). */
export function LoginScreen({ onSwitchToRegister }: { onSwitchToRegister: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const login = useAuthStore((state) => state.login);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async () => {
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
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "flex-start", width: "100%", gap: spacing.xl }}>
          <AuthMonogram />
          <AuthIntro title={t("auth.loginTitle")} description={t("auth.loginDescription")} />
        </View>

        <View style={{ width: "100%", gap: spacing.lg }}>
          <AuthField label={t("auth.loginIdentifier")} icon="person-outline">
            <AuthTextInput
              autoCapitalize="none"
              autoCorrect={false}
              value={identifier}
              onChangeText={setIdentifier}
              placeholder={t("auth.loginIdentifierPlaceholder")}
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
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              value={password}
              onChangeText={setPassword}
              placeholder={t("auth.passwordPlaceholder")}
            />
          </AuthField>

          <Pressable>
            <Text style={{ color: tokens.textPrimary, fontSize: 13, textAlign: "right" }}>{t("auth.forgotPassword")}</Text>
          </Pressable>

          {error && <Text style={{ color: tokens.error, fontSize: 13 }}>{error}</Text>}
        </View>

        <View style={{ width: "100%", gap: spacing.lg }}>
          <Button
            label={t("auth.login")}
            onPress={onSubmit}
            disabled={submitting}
            loading={submitting}
            style={{ borderRadius: 999, shadowColor: "#000", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.4, shadowRadius: 28, elevation: 8 }}
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, width: "100%" }}>
            <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: tokens.surfaceSecondary }} />
            <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("auth.orDivider")}</Text>
            <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: tokens.surfaceSecondary }} />
          </View>

          {/* UI only - no Apple/Google auth is wired up yet, on purpose (implémenté plus tard). */}
          <View style={{ width: "100%", gap: spacing.sm }}>
            <Pressable
              style={[styles.socialButton, { backgroundColor: tokens.surface, borderColor: "#000000" }]}>
              <Ionicons name="logo-apple" size={19} color={tokens.textPrimary} />
              <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("auth.loginWithApple")}</Text>
            </Pressable>
            <Pressable
              style={[styles.socialButton, { backgroundColor: tokens.surface, borderColor: "#000000" }]}>
              <Ionicons name="logo-google" size={19} color={tokens.textPrimary} />
              <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("auth.loginWithGoogle")}</Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", justifyContent: "center", gap: 4 }}>
            <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("auth.noAccountYet")}</Text>
            <Pressable onPress={onSwitchToRegister}>
              <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("auth.goToRegister")}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    gap: spacing.xxl,
  },
  socialButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    height: 52,
    borderWidth: 1,
    borderRadius: 12,
    width: "100%",
  },
});
