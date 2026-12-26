import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { useAuthStore } from "@/auth/useAuthStore";
import { userService } from "@/services/userService";
import { AccountVerificationRows } from "./AccountVerificationCard";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS } from "./profileDesign";

/** "Compte" page of Réglages (StackPanel): e-mail confirmation status and sign-out (tear-off
 * ticket). GYM-231: the account deletion moved to Réglages, Confidentialité (DeleteAccountSection). */
export function AccountSettings() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const logout = useAuthStore((state) => state.logout);
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });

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
        <Button testID="logout-button" label={t("auth.logout")} onPress={logout} variant="secondary" />
      </FadeSlideIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING },
});
