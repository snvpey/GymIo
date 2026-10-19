import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { useAuthStore } from "@/auth/useAuthStore";
import { userService } from "@/services/userService";
import { ApiError } from "@/services/apiClient";
import { privacyService } from "@/services/privacyService";
import { ProfileSubScreenHeader } from "./ProfileSubScreenHeader";
import { PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW, profileScreenBackground } from "./profileDesign";

/** Follows the "Compte" frame of the Figma profile mockup - a "CONNEXION ET SÉCURITÉ" card, an
 * outlined logout button, and a red danger-zone card. The Figma also shows password-change,
 * two-factor auth, a device-session list and a soft 30-day-retention "deactivate" flow, none of
 * which the backend supports - those rows are left out rather than faked, and the danger zone
 * keeps the real immediate/hard delete flow with accurate copy instead of the mockup's "30 jours"
 * wording. The Figma's overflow ("•••") menu and "Fonctions bêta" toggle are also omitted. */
export function ProfileAccountScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const logout = useAuthStore((state) => state.logout);
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");

  const deleteAccountMutation = useMutation({
    mutationFn: () => privacyService.deleteAccount(password),
    onSuccess: () => logout(),
    onError: (error: unknown) => {
      const message =
        error instanceof ApiError && error.problem.status === 401
          ? t("profile.deleteAccountErrorInvalidPassword")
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

  const background = profileScreenBackground(mode, tokens.groupedBackground);

  return (
    <View testID="profile-account-screen" style={{ flex: 1, backgroundColor: background }}>
      <ProfileSubScreenHeader title={t("profile.menuAccount")} />
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
        <FadeSlideIn index={0}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.sectionLoginSecurity")}</Text>
          <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
            <View style={styles.row}>
              <View style={[styles.rowIcon, { backgroundColor: tokens.groupedBackground }]}>
                <Ionicons name="mail-outline" size={18} color={tokens.textSecondary} />
              </View>
              <View style={styles.rowTextColumn}>
                <Text style={[styles.rowLabel, { color: tokens.textSecondary }]}>{t("profile.email")}</Text>
                <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }} numberOfLines={1}>
                  {profileQuery.data.email}
                </Text>
              </View>
            </View>
          </View>
        </FadeSlideIn>

        <FadeSlideIn index={1}>
          <Button label={t("auth.logout")} onPress={logout} variant="secondary" style={styles.logoutButton} />
        </FadeSlideIn>

        <FadeSlideIn index={2}>
          <Text style={[styles.sectionLabel, { color: tokens.error }]}>{t("profile.dangerZone")}</Text>
          <View style={[styles.card, styles.dangerCard, { backgroundColor: tokens.surface, borderColor: tokens.error }]}>
            {!confirming ? (
              <Button label={t("profile.deleteAccount")} onPress={() => setConfirming(true)} variant="destructive" />
            ) : (
              <View style={styles.confirmColumn}>
                <Text style={{ color: tokens.textPrimary }}>{t("profile.deleteAccountConfirmTitle")}</Text>
                <TextInput
                  style={[styles.input, { borderColor: tokens.separator, color: tokens.textPrimary }]}
                  placeholder={t("profile.deleteAccountPasswordPlaceholder")}
                  placeholderTextColor={tokens.textTertiary}
                  secureTextEntry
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
                    style={styles.confirmButton}
                  />
                </View>
              </View>
            )}
          </View>
        </FadeSlideIn>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  sectionLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rowIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowTextColumn: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 11, fontWeight: "600", letterSpacing: 0.4, textTransform: "uppercase" },
  logoutButton: {},
  dangerCard: { borderWidth: 1 },
  confirmColumn: { gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: 8, padding: spacing.md, fontSize: 15 },
  confirmActions: { flexDirection: "row", gap: spacing.sm },
  confirmButton: { flex: 1 },
});
