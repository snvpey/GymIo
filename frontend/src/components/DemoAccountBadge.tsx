import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";

/**
 * GYM-233: « Compte GymIo » badge of the GymIo team's demo accounts, next to their user name on
 * their profile, their cards and their posts. Nothing is drawn for a real account, nor when an
 * older backend does not send the flag.
 */
export function DemoAccountBadge({ demo, testID }: { demo: boolean | undefined; testID?: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  if (!demo) return null;
  return (
    <View
      testID={testID ?? "demo-account-badge"}
      accessible
      accessibilityLabel={t("social.demoBadgeLabel")}
      style={[styles.badge, { backgroundColor: tokens.surfaceSecondary, borderColor: tokens.separator }]}>
      <Text style={[styles.label, { color: tokens.textSecondary }]} numberOfLines={1}>
        {t("social.demoBadge")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  label: {
    ...typography.caption,
    fontWeight: "600",
  },
});
