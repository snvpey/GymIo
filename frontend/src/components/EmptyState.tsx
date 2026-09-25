import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

/** Shared full-screen empty-state: no fabricated charts/zero-values when there is no data yet.
 * An icon badge above the message gives an otherwise blank screen something to look at (item 3 -
 * a fresh account's screens looked bare with just a line of gray text floating in the middle). */
export function EmptyState({
  message,
  icon = "file-tray-outline",
}: {
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { tokens } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: tokens.background }]}>
      <View style={[styles.iconBadge, { backgroundColor: tokens.surfaceSecondary }]}>
        <Ionicons name={icon} size={26} color={tokens.textTertiary} />
      </View>
      <Text style={[styles.text, { color: tokens.textSecondary }]}>{message}</Text>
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
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: typography.body.fontSize,
    textAlign: "center",
  },
});
