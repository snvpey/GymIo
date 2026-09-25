import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";

/** Rounded-rect row with a leading accent marker, title/subtitle, and a trailing chevron. */
export function TagRow({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle?: string;
  onPress?: () => void;
}) {
  const { tokens } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: tokens.surface, borderColor: tokens.separator },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.marker, { backgroundColor: tokens.accent }]} />
      <View style={styles.textColumn}>
        <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{title}</Text>
        {subtitle && <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{subtitle}</Text>}
      </View>
      {onPress && <Ionicons name="chevron-forward" size={20} color={tokens.textTertiary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
  marker: {
    width: 4,
    height: 32,
    borderRadius: radius.sm,
  },
  textColumn: {
    flex: 1,
    gap: 2,
  },
});
