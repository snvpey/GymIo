import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "./Button";

/** Compact empty-state for a card/widget that sits among other cards (Home's Focus musculaire,
 * Coffre-fort preview, activity grid) - an icon badge + message instead of the full-screen
 * <EmptyState>, which would be far too large inside a Card. GYM-149: optional single action.
 * GYM-229 (rules of the GYM-228 analysis): the action is the main one of an empty card, so it is
 * a filled primary button by default, and the icon sits on an accent-tinted tile. */
export function InlineEmptyState({
  icon,
  message,
  actionLabel,
  onAction,
  actionVariant = "primary",
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: "primary" | "secondary";
  testID?: string;
}) {
  const { tokens } = useTheme();
  return (
    <View testID={testID} style={styles.container}>
      <View style={[styles.iconBadge, { backgroundColor: tokens.accentSubtle }]}>
        <Ionicons name={icon} size={20} color={tokens.accent} />
      </View>
      <Text style={[styles.text, { color: tokens.textSecondary }]}>{message}</Text>
      {actionLabel && onAction && (
        <Button testID={testID ? `${testID}-action` : undefined} label={actionLabel} onPress={onAction} variant={actionVariant} compact />
      )}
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
