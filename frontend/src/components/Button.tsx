import React from "react";
import { Pressable, StyleSheet, Text, ViewStyle } from "react-native";
import { SwitchLoader } from "./motion/SwitchLoader";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { ON_DANGER } from "@/theme/fixedColors";

export type ButtonVariant = "primary" | "secondary" | "destructive" | "plain";

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  loading,
  compact,
  style,
  testID,
}: {
  testID?: string;
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  // item 4: a spinner in place of the label while a request is in flight (login, register, ...)
  // instead of the button just going flat/disabled with no feedback that something is happening.
  loading?: boolean;
  /** Smaller control for secondary actions inside a card (15 pt label, still a 44 pt target). */
  compact?: boolean;
  style?: ViewStyle;
}) {
  const { tokens } = useTheme();

  const backgroundColor =
    variant === "primary"
      ? tokens.accent
      : variant === "destructive"
        ? tokens.error
        : variant === "secondary"
          ? tokens.surfaceSecondary
          : "transparent";
  const textColor =
    variant === "primary"
      ? tokens.onAccent
      : variant === "destructive"
        ? ON_DANGER // error stays red in both themes, so its text stays white regardless of onAccent
        : variant === "secondary"
          ? tokens.textPrimary
          : tokens.accent;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor },
        compact && styles.compact,
        variant === "plain" && styles.plainPadding,
        pressed && !disabled && !loading && styles.pressed,
        // Loading keeps full opacity so the loader reads clearly; only a real disabled state fades.
        disabled && !loading && styles.disabled,
        style,
      ]}>
      {loading ? (
        // Shared loading motion of every button (kokonutui switch-button: sun folding into a moon).
        <SwitchLoader color={textColor} background={variant === "plain" ? tokens.background : backgroundColor} />
      ) : (
        <Text style={[styles.label, compact && styles.compactLabel, { color: textColor }]} numberOfLines={2}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function IconButton({ symbol, onPress, tint }: { symbol: string; onPress: () => void; tint?: string }) {
  const { tokens } = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
      <Text style={{ color: tint ?? tokens.accent, fontSize: 17, fontWeight: "600" }}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  compact: {
    minHeight: 44,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  plainPadding: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.4,
  },
  label: {
    fontSize: typography.headline.fontSize,
    fontWeight: typography.headline.fontWeight,
    textAlign: "center",
  },
  compactLabel: {
    fontSize: 15,
  },
  iconButton: {
    minWidth: 32,
    minHeight: 32,
    alignItems: "center",
    justifyContent: "center",
  },
});
