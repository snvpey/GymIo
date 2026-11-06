import React, { useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { authService } from "@/services/authService";
import { Button } from "@/components/Button";
import { AuthField, AuthIntro, AuthTextInput } from "./AuthUI";
import { AuthScreenLayout } from "./AuthScreenLayout";
import { accountErrorMessage } from "./accountErrors";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Asks for a reset link. The backend answers the same way whether the address exists or not. */
export function ForgotPasswordScreen({ initialEmail, onBack }: { initialEmail?: string; onBack: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [email, setEmail] = useState(initialEmail ?? "");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async () => {
    const value = email.trim();
    if (!EMAIL_PATTERN.test(value)) {
      setError(t("account.errors.invalidEmail"));
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await authService.forgotPassword(value);
      setSentTo(value);
    } catch (e) {
      setError(accountErrorMessage(e, t));
    } finally {
      setSubmitting(false);
    }
  };

  if (sentTo) {
    return (
      <AuthScreenLayout onBack={onBack}>
        <AuthIntro title={t("account.forgotSentTitle")} description={t("account.forgotSentDescription", { email: sentTo })} />
        <Button label={t("account.backToLogin")} onPress={onBack} style={{ borderRadius: radius.pill }} />
      </AuthScreenLayout>
    );
  }

  return (
    <AuthScreenLayout onBack={onBack}>
      <AuthIntro title={t("account.forgotTitle")} description={t("account.forgotDescription")} />
      <View style={{ width: "100%", gap: spacing.lg }}>
        <AuthField label={t("auth.email")} icon="mail-outline">
          <AuthTextInput
            testID="forgot-email"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            value={email}
            onChangeText={setEmail}
            placeholder={t("auth.emailPlaceholder")}
            onSubmitEditing={onSubmit}
            returnKeyType="send"
          />
        </AuthField>
        {error && <Text style={{ color: tokens.error, fontSize: 13 }}>{error}</Text>}
      </View>
      <Button
        label={t("account.forgotSubmit")}
        onPress={onSubmit}
        disabled={submitting || email.trim().length === 0}
        loading={submitting}
        style={{ borderRadius: radius.pill }}
      />
    </AuthScreenLayout>
  );
}
