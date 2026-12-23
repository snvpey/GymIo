import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "./Button";

/** Shared full-screen empty-state: no fabricated charts/zero-values when there is no data yet.
 * An icon badge above the message gives an otherwise blank screen something to look at (item 3 -
 * a fresh account's screens looked bare with just a line of gray text floating in the middle).
 *
 * GYM-149: an empty screen should say what to do, not only that there is nothing. Pass
 * `actionLabel` + `onAction` to give it the one action that fills it.
 *
 * GYM-229: no background of its own (it drew a black frame inside dark cards) and the icon sits on
 * an accent-tinted tile. */
export function EmptyState({
  message,
  icon = "file-tray-outline",
  actionLabel,
  onAction,
}: {
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { tokens } = useTheme();

  return (
    <View style={styles.container}>
      <View style={[styles.iconBadge, { backgroundColor: tokens.accentSubtle }]}>
        <Ionicons name={icon} size={26} color={tokens.accent} />
      </View>
      <Text style={[styles.text, { color: tokens.textSecondary }]}>{message}</Text>
      {actionLabel && onAction && <Button label={actionLabel} onPress={onAction} compact style={styles.action} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: typography.body.fontSize,
    textAlign: "center",
  },
  action: { marginTop: spacing.xs, paddingHorizontal: spacing.xl },
});
