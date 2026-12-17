import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { ThemePreference, useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { parseHex, radius, spacing } from "@/theme/tokens";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { ThemeSwitch } from "@/components/motion/ThemeSwitch";
import { Button } from "@/components/Button";
import { ACCENT_SWATCHES, BACKGROUND_SWATCHES } from "@/theme/customSwatches";
import { navigateToTab } from "@/navigation/navigationRef";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS } from "./profileDesign";

const THEME_OPTIONS: { value: ThemePreference; icon: keyof typeof Ionicons.glyphMap; labelKey: string; descriptionKey: string }[] = [
  { value: "automatic", icon: "phone-portrait-outline", labelKey: "profile.appearanceAutomatic", descriptionKey: "profile.appearanceSystemDescription" },
  { value: "light", icon: "sunny-outline", labelKey: "profile.appearanceLight", descriptionKey: "profile.appearanceLightDescription" },
  { value: "dark", icon: "moon-outline", labelKey: "profile.appearanceDark", descriptionKey: "profile.appearanceDarkDescription" },
  { value: "beginner", icon: "flash-outline", labelKey: "profile.appearanceBeginner", descriptionKey: "profile.appearanceBeginnerDescription" },
  { value: "custom", icon: "color-palette-outline", labelKey: "profile.appearanceCustom", descriptionKey: "profile.appearanceCustomDescription" },
];


export const THEME_PREFERENCE_LABEL_KEYS: Record<ThemePreference, string> = {
  automatic: "profile.appearanceAutomatic",
  light: "profile.appearanceLight",
  dark: "profile.appearanceDark",
  beginner: "profile.appearanceBeginner",
  custom: "profile.appearanceCustom",
};

/** "Apparence" page of Réglages (StackPanel): the sun/moon switch for a quick light/dark flip,
 * the theme rows (automatic/light/dark/beginner/custom) and, for the custom theme, its colors and
 * a preview on the real Home screen (GYM-193). */
export function AppearanceSettings() {
  const { t } = useTranslation();
  const { tokens, preference, setPreference, customColors, setCustomColors, setPreviewColors } = useTheme();

  const previewOnHome = () => {
    setPreviewColors(customColors);
    navigateToTab("Home");
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
      {/* GYM-151: one line per control, no explanatory paragraph. */}
      <FadeSlideIn index={1}>
        <View style={[styles.card, styles.switchRow, { backgroundColor: tokens.surface }]}>
          <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600", flex: 1 }}>{t("profile.appearanceDarkToggle")}</Text>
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
                accessibilityHint={t(option.descriptionKey)}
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
                <Text style={[styles.themeTextColumn, { color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }]}>
                  {t(option.labelKey)}
                </Text>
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

      {preference === "custom" && (
        <FadeSlideIn index={3}>
          <ColorPicker
            title={t("profile.appearanceBackgroundTitle")}
            swatches={BACKGROUND_SWATCHES}
            value={customColors.background}
            onChange={(background) => setCustomColors({ ...customColors, background })}
            testID="custom-background"
          />
          <ColorPicker
            title={t("profile.appearanceAccentTitle")}
            swatches={ACCENT_SWATCHES}
            value={customColors.accent}
            onChange={(accent) => setCustomColors({ ...customColors, accent })}
            testID="custom-accent"
          />
          {/* The accent shown is the one actually used: nudged when the picked one would not read on this background. */}
          {customColors.accent.toUpperCase() !== tokens.accent.toUpperCase() && (
            <Text style={{ color: tokens.textSecondary, fontSize: 13, marginBottom: spacing.md }}>{t("profile.appearanceContrastAdjusted")}</Text>
          )}
          <Button testID="appearance-preview-home" label={t("profile.appearancePreviewOnHome")} variant="secondary" onPress={previewOnHome} />
        </FadeSlideIn>
      )}
    </ScrollView>
  );
}

/** GYM-181: a row of swatches plus a field for any hex code. */
function ColorPicker({
  title,
  swatches,
  value,
  onChange,
  testID,
}: {
  title: string;
  swatches: string[];
  value: string;
  onChange: (color: string) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const draftValid = parseHex(draft) != null;

  const submitDraft = () => {
    const normalized = draft.trim().startsWith("#") ? draft.trim() : `#${draft.trim()}`;
    if (parseHex(normalized)) onChange(normalized.toUpperCase());
  };

  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{title}</Text>
      <View style={[styles.card, styles.pickerCard, { backgroundColor: tokens.surface }]}>
        <View style={styles.swatchRow}>
          {swatches.map((color) => {
            const selected = color.toUpperCase() === value.toUpperCase();
            return (
              <Pressable
                key={color}
                testID={`${testID}-${color}`}
                onPress={() => onChange(color)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={t("profile.appearanceSwatch", { color })}
                style={[styles.swatch, { backgroundColor: color, borderColor: selected ? tokens.textPrimary : tokens.separator, borderWidth: selected ? 3 : 1 }]}
              />
            );
          })}
        </View>
        <View style={styles.hexRow}>
          <View style={[styles.hexPreview, { backgroundColor: draftValid ? draft : "transparent", borderColor: tokens.separator }]} />
          <TextInput
            testID={`${testID}-hex`}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={submitDraft}
            onBlur={submitDraft}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={7}
            placeholder={t("profile.appearanceHexPlaceholder")}
            placeholderTextColor={tokens.textTertiary}
            accessibilityLabel={t("profile.appearanceHexLabel")}
            style={[styles.hexInput, { color: tokens.textPrimary, borderColor: tokens.separator }]}
          />
        </View>
      </View>
    </View>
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
  themeIcon: { width: 38, height: 38, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  themeTextColumn: { flex: 1, gap: 2 },
  radioOuter: { width: 20, height: 20, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioInner: { width: 8, height: 8, borderRadius: radius.pill },
  pickerCard: { padding: PROFILE_CARD_PADDING, gap: spacing.md },
  swatchRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  swatch: { width: 34, height: 34, borderRadius: radius.pill },
  hexRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  hexPreview: { width: 28, height: 28, borderRadius: radius.sm, borderWidth: 1 },
  hexInput: { flex: 1, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: 15 },
});
