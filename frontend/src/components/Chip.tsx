import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { tokens } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: tokens.separator, backgroundColor: tokens.surfaceSecondary },
        selected && { backgroundColor: tokens.accent, borderColor: tokens.accent },
        pressed && styles.pressed,
      ]}>
      <View style={styles.content}>
        {selected && <Ionicons name="checkmark-circle" size={16} color={tokens.onAccent} />}
        <Text style={[styles.label, { color: selected ? tokens.onAccent : tokens.textPrimary }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  label: {
    fontSize: typography.callout.fontSize,
    fontWeight: "500",
  },
});
