import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { ACCENT_SWATCHES, BACKGROUND_SWATCHES } from "@/theme/customSwatches";
import { navigateToTab } from "@/navigation/navigationRef";
import { useDeviceInsets } from "./TopBanners";
import { Button } from "./Button";

/**
 * GYM-193: the custom theme is tried on the real Home screen. Réglages > Apparence starts the
 * preview and opens Home; this panel floats at the bottom (in place of the tab bar) with the
 * swatches, so every tap recolors the Home screen live. "Appliquer" saves the colors, "Annuler"
 * puts the previous theme back; both go back to Réglages.
 */
export function ThemePreviewPanel() {
  const { t } = useTranslation();
  const { tokens, previewColors, setPreviewColors, applyPreview } = useTheme();
  const insets = useDeviceInsets();

  if (!previewColors) return null;

  const close = (apply: boolean) => {
    if (apply) applyPreview();
    else setPreviewColors(null);
    navigateToTab("Settings");
  };

  const swatchRow = (title: string, swatches: string[], value: string, onPick: (color: string) => void, testID: string) => (
    <View style={styles.group}>
      <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatchRow}>
        {swatches.map((color) => {
          const selected = color.toUpperCase() === value.toUpperCase();
          return (
            <Pressable
              key={color}
              testID={`${testID}-${color}`}
              onPress={() => onPick(color)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={t("profile.appearanceSwatch", { color })}
              hitSlop={4}
              style={[
                styles.swatch,
                { backgroundColor: color, borderColor: selected ? tokens.textPrimary : tokens.separator, borderWidth: selected ? 3 : 1 },
              ]}
            />
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: insets.bottom + spacing.md }]}>
      <View testID="theme-preview-panel" style={[styles.panel, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
        <View>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("profile.appearancePreviewTitle")}</Text>
          <Text style={[styles.hint, { color: tokens.textSecondary }]}>{t("profile.appearancePreviewHint")}</Text>
        </View>
        {swatchRow(
          t("profile.appearanceBackgroundTitle"),
          BACKGROUND_SWATCHES,
          previewColors.background,
          (background) => setPreviewColors({ ...previewColors, background }),
          "preview-background",
        )}
        {swatchRow(
          t("profile.appearanceAccentTitle"),
          ACCENT_SWATCHES,
          previewColors.accent,
          (accent) => setPreviewColors({ ...previewColors, accent }),
          "preview-accent",
        )}
        <View style={styles.actions}>
          <View style={styles.action}>
            <Button testID="theme-preview-cancel" label={t("common.cancel")} variant="secondary" onPress={() => close(false)} />
          </View>
          <View style={styles.action}>
            <Button testID="theme-preview-apply" label={t("profile.appearancePreviewApply")} onPress={() => close(true)} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: "absolute", left: 0, right: 0, alignItems: "center", paddingHorizontal: spacing.lg },
  panel: {
    width: "100%",
    maxWidth: 420,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.md,
  },
  title: { fontSize: 15, fontWeight: "700" },
  hint: { fontSize: 12, marginTop: 2 },
  group: { gap: spacing.xs },
  groupLabel: { fontSize: 12, fontWeight: "600" },
  swatchRow: { gap: spacing.sm, paddingVertical: 2 },
  swatch: { width: 32, height: 32, borderRadius: radius.pill },
  actions: { flexDirection: "row", gap: spacing.sm },
  action: { flex: 1 },
});
