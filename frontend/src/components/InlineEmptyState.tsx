import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

/** Compact empty-state for a card/widget that sits among other cards (Home's Focus musculaire,
 * Coffre-fort preview, activity grid) - an icon badge + message instead of the full-screen
 * <EmptyState>, which would be far too large inside a Card. */
export function InlineEmptyState({
  icon,
  message,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  message: string;
}) {
  const { tokens } = useTheme();
  return (
    <View style={styles.container}>
      <View style={[styles.iconBadge, { backgroundColor: tokens.surfaceSecondary }]}>
        <Ionicons name={icon} size={20} color={tokens.textTertiary} />
      </View>
      <Text style={[styles.text, { color: tokens.textSecondary }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: typography.callout.fontSize,
    textAlign: "center",
    paddingHorizontal: spacing.md,
  },
});
