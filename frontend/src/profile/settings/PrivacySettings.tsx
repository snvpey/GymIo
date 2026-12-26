import React from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { EmptyState } from "@/components/EmptyState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { LoadingState } from "@/components/LoadingState";
import { spacing } from "@/theme/tokens";
import { userService } from "@/services/userService";
import { PrivacyTab } from "../tabs/PrivacyTab";
import { DeleteAccountSection } from "./DeleteAccountSection";

/**
 * GYM-231: « Confidentialité », the one place of Réglages for everything about the account's
 * privacy: public profile and what it shows, sharing by default, visibility of new posts, blocked
 * accounts, consents, and my data (export, history, account deletion). These settings are nowhere
 * else in the app anymore (formerly the Confidentialité tab of the profile and the Compte page).
 */
export function PrivacySettings() {
  const { t } = useTranslation();
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });

  if (profileQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }
  if (profileQuery.isError || !profileQuery.data) {
    return <EmptyState icon="alert-circle-outline" message={t("common.error")} />;
  }

  return (
    <ScrollView
      testID="privacy-settings-screen"
      contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
      <PrivacyTab profile={profileQuery.data} />
      <FadeSlideIn index={6}>
        <DeleteAccountSection />
      </FadeSlideIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
});
