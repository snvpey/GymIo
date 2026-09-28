import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { LoadingState } from "@/components/LoadingState";
import { privacyService } from "@/services/privacyService";

// Reuses the existing generic consent system (see PrivacyController/PrivacyService on the
// backend) with a dedicated consentType rather than a new table/endpoint just for this.
const TERMS_CONSENT_TYPE = "TERMS_AND_CONDITIONS";

/**
 * Gates the authenticated app (item 8): a user cannot reach the main tabs until they accept the
 * terms - this is mandatory and re-shown on every login until accepted.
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

  if (consentsQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }

  const termsAccepted = consentsQuery.data?.some((c) => c.consentType === TERMS_CONSENT_TYPE && c.granted) ?? false;

  if (!termsAccepted) {
    return <TermsStep />;
  }

  return <>{children}</>;
}

function TermsStep() {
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
          {t("terms.bodyIntro")}
        </Text>
        <View style={[styles.textCard, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("terms.bodyText")}</Text>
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
  textCard: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg },
  checkboxRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  bottomBar: { padding: spacing.lg, borderTopWidth: 1 },
});
