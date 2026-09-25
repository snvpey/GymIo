import React from "react";
import { Alert, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useFocusEffect } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Subscription, subscriptionService } from "@/services/subscriptionService";
import { ProfileSubScreenHeader } from "./ProfileSubScreenHeader";
import { PROFILE_ACCENT, PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW, PROFILE_SUMMARY_CARD_BG, profileScreenBackground } from "./profileDesign";

const BENEFITS: { icon: keyof typeof Ionicons.glyphMap; labelKey: string }[] = [
  { icon: "sparkles-outline", labelKey: "profile.subscriptionBenefitPersonalized" },
  { icon: "trending-up-outline", labelKey: "profile.subscriptionBenefitTracking" },
  { icon: "analytics-outline", labelKey: "profile.subscriptionBenefitAnalytics" },
];

/** Follows the "Abonnement" frame of the Figma profile mockup - a dark "Formule actuelle" summary
 * card, a "VOS AVANTAGES" card, and a restyled history list. The Figma also shows a fake price
 * ("79,99 € / an"), a fake renewal date, and a "FACTURATION" card with a fake card number and
 * receipt count - none of that is fabricated here: the real price/renewal/payment-method data
 * lives entirely on Stripe's own hosted Checkout and Billing Portal pages this screen opens, so
 * the summary card only ever shows the real plan name and real start date from our own database.
 *
 * v2 only: switching plans is real money now, so there is no more "flip a boolean" toggle button.
 * FREE -> PREMIUM opens a Stripe Checkout Session; managing/canceling an existing PREMIUM plan
 * opens Stripe's Billing Portal. Either way, the local plan only ever changes once Stripe's
 * webhook confirms it - see SubscriptionService on the backend - so this screen just refetches
 * ["subscription-current"]/["subscription-history"] whenever it regains focus (the user coming
 * back from Stripe's in-browser flow) instead of trusting any local optimistic update. */
export function ProfileSubscriptionScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const queryClient = useQueryClient();

  const currentQuery = useQuery({ queryKey: ["subscription-current"], queryFn: subscriptionService.getCurrent });
  const historyQuery = useQuery({ queryKey: ["subscription-history"], queryFn: subscriptionService.getHistory });

  useFocusEffect(
    React.useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ["subscription-current"] });
      queryClient.invalidateQueries({ queryKey: ["subscription-history"] });
    }, [queryClient]),
  );

  const checkoutMutation = useMutation({
    mutationFn: subscriptionService.createCheckoutSession,
    onSuccess: ({ url }) => Linking.openURL(url),
    onError: () => Alert.alert(t("subscription.checkoutError")),
  });

  const portalMutation = useMutation({
    mutationFn: subscriptionService.createBillingPortalSession,
    onSuccess: ({ url }) => Linking.openURL(url),
    onError: () => Alert.alert(t("subscription.portalError")),
  });

  if (currentQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }
  if (currentQuery.isError || !currentQuery.data) {
    return <EmptyState icon="alert-circle-outline" message={t("common.error")} />;
  }

  const current = currentQuery.data;
  const isPremium = current.type === "PREMIUM";
  const planLabel = isPremium ? t("subscription.planPremium") : t("subscription.planFree");
  const background = profileScreenBackground(mode, tokens.groupedBackground);

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ProfileSubScreenHeader title={t("profile.menuSubscription")} />
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
        <FadeSlideIn index={0}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("subscription.currentPlan")}</Text>
          <View style={[styles.summaryCard, { backgroundColor: PROFILE_SUMMARY_CARD_BG }]}>
            <View style={[styles.planBadge, { backgroundColor: isPremium ? PROFILE_ACCENT : "#3a3a3d" }]}>
              <Ionicons name={isPremium ? "star" : "star-outline"} size={13} color="#ffffff" />
              <Text style={styles.planBadgeText}>{planLabel}</Text>
            </View>
            <Text style={styles.summarySince}>
              {t("profile.subscriptionSince")} {new Date(current.startDate).toLocaleDateString("fr-FR")}
            </Text>
            <Button
              label={isPremium ? t("subscription.manageSubscription") : t("subscription.switchToPremium")}
              onPress={() => (isPremium ? portalMutation.mutate() : checkoutMutation.mutate())}
              variant="secondary"
              disabled={checkoutMutation.isPending || portalMutation.isPending}
              style={styles.switchButton}
            />
          </View>
        </FadeSlideIn>

        <FadeSlideIn index={1}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.subscriptionBenefitsTitle")}</Text>
          <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
            {BENEFITS.map((benefit, index) => (
              <View key={benefit.labelKey}>
                {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
                <View style={styles.benefitRow}>
                  <View style={[styles.benefitIcon, { backgroundColor: tokens.groupedBackground }]}>
                    <Ionicons name={benefit.icon} size={18} color={PROFILE_ACCENT} />
                  </View>
                  <Text style={{ color: tokens.textPrimary, fontSize: 14, flex: 1 }}>{t(benefit.labelKey)}</Text>
                </View>
              </View>
            ))}
          </View>
        </FadeSlideIn>

        <FadeSlideIn index={2}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.subscriptionHistoryTitle")}</Text>
          {historyQuery.data && historyQuery.data.content.length > 0 ? (
            <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
              {historyQuery.data.content.map((entry: Subscription, index: number) => (
                <View key={entry.id}>
                  {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
                  <View style={styles.historyRow}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: "600" }}>
                      {entry.type === "PREMIUM" ? t("subscription.planPremium") : t("subscription.planFree")}
                    </Text>
                    <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
                      {new Date(entry.startDate).toLocaleDateString("fr-FR")}
                      {entry.endDate ? ` → ${new Date(entry.endDate).toLocaleDateString("fr-FR")}` : ""}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <EmptyState icon="time-outline" message={t("subscription.historyEmpty")} />
          )}
        </FadeSlideIn>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  sectionLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, marginBottom: spacing.sm },
  summaryCard: { borderRadius: 22, padding: spacing.lg, gap: spacing.sm },
  planBadge: {
    flexDirection: "row",
    alignSelf: "flex-start",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 999,
  },
  planBadgeText: { color: "#ffffff", fontSize: 12, fontWeight: "700" },
  summarySince: { color: "#b9b7b2", fontSize: 12 },
  switchButton: { marginTop: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: spacing.md },
  divider: { height: 1, marginVertical: spacing.sm },
  benefitRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  benefitIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  historyRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
