import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { ThemePreference, useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { ThemeSwitch } from "@/components/motion/ThemeSwitch";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS, PROFILE_SUMMARY_CARD_BG } from "./profileDesign";

const THEME_OPTIONS: { value: ThemePreference; icon: keyof typeof Ionicons.glyphMap; labelKey: string; descriptionKey: string }[] = [
  { value: "automatic", icon: "phone-portrait-outline", labelKey: "profile.appearanceAutomatic", descriptionKey: "profile.appearanceSystemDescription" },
  { value: "light", icon: "sunny-outline", labelKey: "profile.appearanceLight", descriptionKey: "profile.appearanceLightDescription" },
  { value: "dark", icon: "moon-outline", labelKey: "profile.appearanceDark", descriptionKey: "profile.appearanceDarkDescription" },
];

export const THEME_PREFERENCE_LABEL_KEYS: Record<ThemePreference, string> = {
  automatic: "profile.appearanceAutomatic",
  light: "profile.appearanceLight",
  dark: "profile.appearanceDark",
};

/** "Apparence" page of Réglages (StackPanel): the sun/moon switch for a quick light/dark flip,
 * the three theme rows (automatic/light/dark) and a live preview card. */
export function AppearanceSettings() {
  const { t } = useTranslation();
  const { tokens, preference, setPreference } = useTheme();

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
      <FadeSlideIn index={0}>
        <Text style={[styles.introDescription, { color: tokens.textSecondary }]}>{t("profile.appearanceIntroDescription")}</Text>
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <View style={[styles.card, styles.switchRow, { backgroundColor: tokens.surface }]}>
          <View style={styles.themeTextColumn}>
            <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t("profile.appearanceDarkToggle")}</Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("profile.appearanceDarkToggleHint")}</Text>
          </View>
          <ThemeSwitch />
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={2}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.appearance")}</Text>
        <View style={[styles.card, { backgroundColor: tokens.surface }]}>
          {THEME_OPTIONS.map((option, index) => {
            const selected = preference === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setPreference(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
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
                  <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t(option.descriptionKey)}</Text>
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

      <FadeSlideIn index={3}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.appearancePreviewTitle")}</Text>
        <View style={[styles.previewCard, { backgroundColor: PROFILE_SUMMARY_CARD_BG }]}>
          <View style={styles.previewTopRow}>
            <Text style={styles.previewTitle}>{t("profile.appearancePreviewSession")}</Text>
            <Text style={styles.previewMeta}>42 min</Text>
          </View>
          <View style={styles.previewInnerCard}>
            <View style={[styles.previewIndicator, { backgroundColor: "#F2F2F2" }]} />
            <View style={styles.previewTextColumn}>
              <Text style={styles.previewInnerTitle}>{t("profile.appearancePreviewWorkout")}</Text>
              <Text style={styles.previewInnerMeta}>{t("profile.appearancePreviewMeta")}</Text>
            </View>
          </View>
        </View>
      </FadeSlideIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  introDescription: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  // No overflow:"hidden": each row applies its own top/bottom radius, so corners never poke out.
  card: { borderRadius: PROFILE_CARD_RADIUS },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: PROFILE_CARD_PADDING },
  themeRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: PROFILE_CARD_PADDING },
  themeIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  themeTextColumn: { flex: 1, gap: 2 },
  radioOuter: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioInner: { width: 8, height: 8, borderRadius: 4 },
  previewCard: { borderRadius: 20, padding: spacing.md, gap: spacing.sm },
  previewTopRow: { flexDirection: "row", justifyContent: "space-between" },
  previewTitle: { color: "#ffffff", fontSize: 13 },
  previewMeta: { color: "#a9a7a2", fontSize: 12 },
  previewInnerCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: "#292a2e", borderRadius: 12, padding: spacing.md },
  previewIndicator: { width: 42, height: 64, borderRadius: 12 },
  previewTextColumn: { gap: 6, flex: 1 },
  previewInnerTitle: { color: "#ffffff", fontSize: 15 },
  previewInnerMeta: { color: "#a9a7a2", fontSize: 12 },
});
