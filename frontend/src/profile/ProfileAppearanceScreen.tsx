import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { ThemePreference, useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { ProfileSubScreenHeader } from "./ProfileSubScreenHeader";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS, PROFILE_LABEL_GAP, PROFILE_CARD_SHADOW, PROFILE_SUMMARY_CARD_BG, profileScreenBackground } from "./profileDesign";

const THEME_OPTIONS: { value: ThemePreference; icon: keyof typeof Ionicons.glyphMap; labelKey: string; descriptionKey: string }[] = [
  { value: "automatic", icon: "phone-portrait-outline", labelKey: "profile.appearanceAutomatic", descriptionKey: "profile.appearanceSystemDescription" },
  { value: "light", icon: "sunny-outline", labelKey: "profile.appearanceLight", descriptionKey: "profile.appearanceLightDescription" },
  { value: "dark", icon: "moon-outline", labelKey: "profile.appearanceDark", descriptionKey: "profile.appearanceDarkDescription" },
];

/** Follows the "Apparence" frame of the Figma profile mockup - selectable theme rows (mapped 1:1
 * onto the existing ThemePreference: automatic/light/dark) plus a live preview card, instead of
 * the previous plain SegmentedControl. */
export function ProfileAppearanceScreen() {
  const { t } = useTranslation();
  const { tokens, mode, preference, setPreference } = useTheme();
  const background = profileScreenBackground(mode, tokens.groupedBackground);

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ProfileSubScreenHeader title={t("profile.menuAppearance")} />
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
        <FadeSlideIn index={0}>
          <Text style={[styles.introTitle, { color: tokens.textPrimary }]}>{t("profile.appearanceIntroTitle")}</Text>
          <Text style={[styles.introDescription, { color: tokens.textSecondary }]}>
            {t("profile.appearanceIntroDescription")}
          </Text>
        </FadeSlideIn>

        <FadeSlideIn index={1}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.appearance")}</Text>
          <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
            {THEME_OPTIONS.map((option, index) => {
              const selected = preference === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setPreference(option.value)}
                  style={[
                    styles.themeRow,
                    index === 0 && { borderTopLeftRadius: PROFILE_CARD_RADIUS, borderTopRightRadius: PROFILE_CARD_RADIUS },
                    index === THEME_OPTIONS.length - 1 && {
                      borderBottomLeftRadius: PROFILE_CARD_RADIUS,
                      borderBottomRightRadius: PROFILE_CARD_RADIUS,
                    },
                    { backgroundColor: selected ? tokens.surfaceSecondary : "transparent" },
                  ]}>
                  <View style={[styles.themeIcon, { backgroundColor: selected ? tokens.accent : tokens.groupedBackground }]}>
                    <Ionicons name={option.icon} size={20} color={selected ? tokens.onAccent : tokens.textSecondary} />
                  </View>
                  <View style={styles.themeTextColumn}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t(option.labelKey)}</Text>
                    <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t(option.descriptionKey)}</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      { borderColor: selected ? tokens.accent : tokens.separator, backgroundColor: selected ? tokens.accent : "transparent" },
                    ]}>
                    {selected && <View style={[styles.radioInner, { backgroundColor: tokens.onAccent }]} />}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </FadeSlideIn>

        <FadeSlideIn index={2}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.appearancePreviewTitle")}</Text>
          <View style={[styles.previewCard, { backgroundColor: PROFILE_SUMMARY_CARD_BG }]}>
            <View style={styles.previewTopRow}>
              <Text style={styles.previewTitle}>Séance du jour</Text>
              <Text style={styles.previewMeta}>42 min</Text>
            </View>
            <View style={styles.previewInnerCard}>
              <View style={[styles.previewIndicator, { backgroundColor: "#F2F2F2" }]} />
              <View style={styles.previewTextColumn}>
                <Text style={styles.previewInnerTitle}>Force, haut du corps</Text>
                <Text style={styles.previewInnerMeta}>6 exercices · Intensité modérée</Text>
              </View>
            </View>
          </View>
        </FadeSlideIn>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  introTitle: { fontSize: 24, fontWeight: "700", marginBottom: spacing.xs },
  introDescription: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, marginBottom: spacing.sm },
  // No overflow:"hidden" here - it would clip the shadow (same gotcha as the Profile tabs'
  // cards). Each row already applies its own top/bottom corner radius via the first/last index
  // conditionals below, so square corners never poke out past the card's rounded boundary.
  card: { borderRadius: PROFILE_CARD_RADIUS },
  themeRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: PROFILE_CARD_PADDING },
  themeIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  themeTextColumn: { flex: 1, gap: PROFILE_LABEL_GAP },
  radioOuter: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#ffffff" },
  previewCard: { borderRadius: 22, padding: spacing.md, gap: spacing.sm, height: 190, justifyContent: "flex-start" },
  previewTopRow: { flexDirection: "row", justifyContent: "space-between" },
  previewTitle: { color: "#ffffff", fontSize: 13 },
  previewMeta: { color: "#a9a7a2", fontSize: 11 },
  previewInnerCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: "#292a2e", height: 104, borderRadius: 14, padding: spacing.md },
  previewIndicator: { width: 42, height: 76, borderRadius: 12 },
  previewTextColumn: { gap: spacing.sm },
  previewInnerTitle: { color: "#ffffff", fontSize: 15 },
  previewInnerMeta: { color: "#a9a7a2", fontSize: 12 },
});
