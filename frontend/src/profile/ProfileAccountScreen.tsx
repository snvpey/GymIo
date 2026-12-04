import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { TearButton } from "@/components/motion/TearButton";
import { useAuthStore } from "@/auth/useAuthStore";
import { userService } from "@/services/userService";
import { ApiError } from "@/services/apiClient";
import { privacyService } from "@/services/privacyService";
import { AccountVerificationRows } from "./AccountVerificationCard";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS } from "./profileDesign";

/** "Compte" page of Réglages (StackPanel): e-mail confirmation status, sign-out (tear-off ticket)
 * and the danger zone with the real immediate account deletion. */
export function AccountSettings() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const logout = useAuthStore((state) => state.logout);
  // Google/Apple accounts have no password known to the user: they confirm with "SUPPRIMER".
  const socialLogin = useAuthStore((state) => state.user?.socialLogin ?? false);
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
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

  if (profileQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }
  if (profileQuery.isError || !profileQuery.data) {
    return <EmptyState icon="alert-circle-outline" message={t("common.error")} />;
  }

  return (
    <ScrollView
      testID="profile-account-screen"
      contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
      <FadeSlideIn index={0}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.sectionLoginSecurity")}</Text>
        <View style={[styles.card, { backgroundColor: tokens.surface }]}>
          <AccountVerificationRows email={profileQuery.data.email} />
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <TearButton
          testID="logout-ticket"
          icon="log-out-outline"
          label={t("auth.logout")}
          description={t("auth.logoutTearHint")}
          stubLabel={t("auth.tearStub")}
          confirmedLabel={t("auth.logoutDone")}
          // Lets the stub fly off before the app returns to the welcome screen.
          onConfirm={() => setTimeout(logout, 450)}
        />
      </FadeSlideIn>

      <FadeSlideIn index={2}>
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
      </FadeSlideIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING },
  dangerCard: { borderWidth: 1 },
  confirmColumn: { gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: 12, padding: spacing.md, fontSize: 15 },
  confirmActions: { flexDirection: "row", gap: spacing.sm },
  confirmButton: { flex: 1 },
});
