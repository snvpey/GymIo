import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "./Button";

/** Compact empty-state for a card/widget that sits among other cards (Home's Focus musculaire,
 * Coffre-fort preview, activity grid) - an icon badge + message instead of the full-screen
 * <EmptyState>, which would be far too large inside a Card. GYM-149: optional single action. */
export function InlineEmptyState({
  icon,
  message,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { tokens } = useTheme();
  return (
    <View style={styles.container}>
      <View style={[styles.iconBadge, { backgroundColor: tokens.surfaceSecondary }]}>
        <Ionicons name={icon} size={20} color={tokens.textTertiary} />
      </View>
      <Text style={[styles.text, { color: tokens.textSecondary }]}>{message}</Text>
      {actionLabel && onAction && <Button label={actionLabel} onPress={onAction} variant="secondary" compact />}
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
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: typography.callout.fontSize,
    textAlign: "center",
    paddingHorizontal: spacing.md,
  },
});
