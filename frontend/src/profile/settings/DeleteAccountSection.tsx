import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { showAlert } from "@/utils/alert";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { useAuthStore } from "@/auth/useAuthStore";
import { ApiError } from "@/services/apiClient";
import { privacyService } from "@/services/privacyService";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS } from "../profileDesign";

/**
 * Danger zone with the real immediate account deletion. GYM-231: part of Réglages,
 * Confidentialité (« Mes données »), moved out of the Compte page. Logic unchanged.
 */
export function DeleteAccountSection() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const logout = useAuthStore((state) => state.logout);
  // Google/Apple accounts have no password known to the user: they confirm with "SUPPRIMER".
  const socialLogin = useAuthStore((state) => state.user?.socialLogin ?? false);
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");

  const deleteAccountMutation = useMutation({
    mutationFn: () => privacyService.deleteAccount(password, socialLogin),
    onSuccess: () => logout(),
    onError: (error: unknown) => {
      const message =
        error instanceof ApiError && error.problem.status === 401
          ? t(socialLogin ? "profile.deleteAccountErrorInvalidConfirmation" : "profile.deleteAccountErrorInvalidPassword")
          : t("profile.deleteAccountErrorGeneric");
      showAlert(message);
    },
  });

  return (
    <View testID="delete-account-section">
      <Text style={[styles.sectionLabel, { color: tokens.error }]}>{t("profile.dangerZone")}</Text>
      <View style={[styles.card, styles.dangerCard, { backgroundColor: tokens.surface, borderColor: tokens.error }]}>
        {!confirming ? (
          <Button label={t("profile.deleteAccount")} onPress={() => setConfirming(true)} variant="destructive" />
        ) : (
          <View style={styles.confirmColumn}>
            <Text style={{ color: tokens.textPrimary }}>
              {t(socialLogin ? "profile.deleteAccountConfirmTitleSocial" : "profile.deleteAccountConfirmTitle")}
            </Text>
            <TextInput
              style={[styles.input, { borderColor: tokens.separator, color: tokens.textPrimary }]}
              placeholder={t(socialLogin ? "profile.deleteAccountSocialPlaceholder" : "profile.deleteAccountPasswordPlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              secureTextEntry={!socialLogin}
              autoCapitalize={socialLogin ? "characters" : "none"}
              value={password}
              onChangeText={setPassword}
            />
            <View style={styles.confirmActions}>
              <Button
                label={t("profile.deleteAccountCancel")}
                onPress={() => {
                  setConfirming(false);
                  setPassword("");
                }}
                variant="secondary"
                style={styles.confirmButton}
              />
              <Button
                label={t("profile.deleteAccountConfirm")}
                onPress={() => deleteAccountMutation.mutate()}
                variant="destructive"
                disabled={password.trim().length === 0 || deleteAccountMutation.isPending}
                loading={deleteAccountMutation.isPending}
                style={styles.confirmButton}
              />
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING },
  dangerCard: { borderWidth: 1 },
  confirmColumn: { gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 15 },
  confirmActions: { flexDirection: "row", gap: spacing.sm },
  confirmButton: { flex: 1 },
});
