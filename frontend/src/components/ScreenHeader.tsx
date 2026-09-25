import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

const HEADER_HEIGHT = 64;

/**
 * Shared header bar for full-screen (non-tab) views — back chevron + title on the left, an
 * optional text action on the right. Matches the "Header" frame shared by the Figma "Détail du
 * workout" and "Workout en cours" screens (bg surface, bottom border, 64px tall, safe-area aware).
 */
export function ScreenHeader({
  title,
  onBack,
  actionLabel,
  onAction,
  actionTint,
}: {
  title: string;
  onBack: () => void;
  actionLabel?: string;
  onAction?: () => void;
  actionTint?: string;
}) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ paddingTop: insets.top }}>
      <View style={[styles.header, { backgroundColor: tokens.surface, borderBottomColor: tokens.separator }]}>
        <Pressable onPress={onBack} hitSlop={8} style={styles.backGroup}>
          <Ionicons name="chevron-back" size={20} color={tokens.textPrimary} />
          <Text style={[styles.title, { color: tokens.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
        </Pressable>
        {actionLabel && onAction && (
          <Pressable onPress={onAction} hitSlop={8}>
            <Text style={[styles.action, { color: actionTint ?? tokens.textPrimary }]}>{actionLabel}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: HEADER_HEIGHT,
    borderBottomWidth: 1,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    flexShrink: 1,
  },
  title: { ...typography.headline },
  action: { fontSize: typography.body.fontSize, fontWeight: "500" },
});
