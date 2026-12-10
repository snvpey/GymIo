import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { BrandLoader } from "@/splash/BrandLoader";
import { DetailRow, DetailText } from "@/components/motion/SharedLayoutModal";
import { privacyService } from "@/services/privacyService";
// Reuses the existing generic consent system (see PrivacyController/PrivacyService on the
// backend) with a dedicated consentType rather than a new table/endpoint just for this.
import { getTermsStatus, TERMS_CONSENT_TYPE } from "@/auth/termsAcceptance";


/**
 * Gates the authenticated app (item 8): a user cannot reach the main tabs until they accept the
 * terms - this is mandatory and re-shown on every login until accepted. KAN-105: also re-shown
 * when the accepted version differs from the backend's current policy version.
 *
 * Used to also force a camera/photo-library permissions step right after the terms, on every
 * login - removed ("les autorisations de l'appli sont juste demandées à l'installation/première
 * connexion"): asking upfront, before the person has even seen a feature that needs them, is
 * exactly the pattern to avoid. expo-image-picker already requests each permission itself, right
 * when it's actually needed (see mediaPicker.ts's ensureLibraryPermission, called from the avatar
 * picker and the exercise photo/video pickers) - nothing else needs to pre-request it.
 */
export function TermsGate({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const consentsQuery = useQuery({ queryKey: ["consents"], queryFn: privacyService.getConsents });
  const policyVersionQuery = useQuery({ queryKey: ["policyVersion"], queryFn: privacyService.getPolicyVersion });

  if (consentsQuery.isLoading || policyVersionQuery.isLoading) {
    // Same screen as the splash, so opening the app shows one loading screen, not two.
    return <BrandLoader />;
  }

  const termsStatus = getTermsStatus(consentsQuery.data, policyVersionQuery.data?.currentPolicyVersion);

  if (termsStatus !== "accepted") {
    return <TermsStep outdated={termsStatus === "outdated"} />;
  }

  return <>{children}</>;
}

function TermsStep({ outdated }: { outdated: boolean }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [checked, setChecked] = useState(false);

  const acceptMutation = useMutation({
    mutationFn: () => privacyService.updateConsent(TERMS_CONSENT_TYPE, true),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["consents"] }),
  });

  return (
    <View style={[styles.screen, { backgroundColor: tokens.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
        ]}>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("terms.title")}</Text>
        <Text style={{ color: tokens.textSecondary, ...typography.body, marginBottom: spacing.lg }}>
          {t(outdated ? "terms.updatedIntro" : "terms.bodyIntro")}
        </Text>
        {/* GYM-151: a 3-point summary at rest, the full text opens from the row below it. */}
        <View style={[styles.textCard, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          {["terms.summaryData", "terms.summaryRights", "terms.summaryMedical"].map((key) => (
            <View key={key} style={styles.summaryRow}>
              <Ionicons name="checkmark-circle-outline" size={18} color={tokens.textPrimary} />
              <Text style={{ color: tokens.textPrimary, ...typography.callout, flex: 1 }}>{t(key)}</Text>
            </View>
          ))}
          <View style={[styles.summaryDivider, { backgroundColor: tokens.separator }]} />
          <DetailRow icon="document-text-outline" label={t("terms.readFull")} detailTitle={t("terms.title")}>
            <DetailText>{t("terms.bodyText")}</DetailText>
          </DetailRow>
        </View>
        <Pressable onPress={() => setChecked((v) => !v)} style={styles.checkboxRow} hitSlop={8}>
          <View
            style={[
              styles.checkbox,
              { borderColor: tokens.textPrimary },
              checked && { backgroundColor: tokens.accent, borderColor: tokens.accent },
            ]}>
            {checked && <Ionicons name="checkmark" size={14} color={tokens.onAccent} />}
          </View>
          <Text style={{ color: tokens.textPrimary, ...typography.callout, flex: 1 }}>
            {t("terms.acceptCheckbox")}
          </Text>
        </Pressable>
        {!checked && (
          <Text style={{ color: tokens.textTertiary, ...typography.caption, marginTop: spacing.sm }}>
            {t("terms.mandatoryHint")}
          </Text>
        )}
      </ScrollView>
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
        ]}>
        <Button
          label={t("terms.continueButton")}
          onPress={() => acceptMutation.mutate()}
          disabled={!checked || acceptMutation.isPending}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl },
  title: { ...typography.largeTitle, marginBottom: spacing.md },
  textCard: { borderWidth: 1, borderRadius: radius.lg, paddingTop: spacing.lg, marginBottom: spacing.lg, gap: spacing.md, overflow: "hidden" },
  summaryRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingHorizontal: spacing.lg },
  summaryDivider: { height: StyleSheet.hairlineWidth },
  checkboxRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radius.md,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  bottomBar: { padding: spacing.lg, borderTopWidth: 1 },
});
