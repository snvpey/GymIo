import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

/** iOS-style "‹ Retour" link with a real chevron icon (it used a "‹" text glyph). 44 pt tall target. */
export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { tokens } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={8}
      style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
      <Ionicons name="chevron-back" size={22} color={tokens.textPrimary} />
      <Text style={[styles.label, { color: tokens.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    minHeight: 44,
    marginLeft: -6,
    marginBottom: spacing.sm,
  },
  label: { fontSize: typography.body.fontSize },
});
