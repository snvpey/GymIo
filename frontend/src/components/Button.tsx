import React from "react";
import { Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SwitchLoader } from "./motion/SwitchLoader";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { ON_DANGER } from "@/theme/fixedColors";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { lightImpact } from "./motion/haptics";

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
  icon,
}: {
  testID?: string;
  label: string;
  /** GYM-238: optional icon before the label. */
  icon?: React.ComponentProps<typeof Ionicons>["name"];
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
  const reducedMotion = useReducedMotion();
  // GYM-229: the main action answers the touch with a light tap, like the native iOS buttons.
  const handlePress = () => {
    if (variant === "primary") lightImpact();
    onPress();
  };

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
      onPress={handlePress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor },
        compact && styles.compact,
        variant === "plain" && styles.plainPadding,
        pressed && !disabled && !loading && styles.pressed,
        // GYM-229: slight shrink under the finger (none with Réduire les animations).
        pressed && !disabled && !loading && !reducedMotion && styles.pressedScale,
        // Loading keeps full opacity so the loader reads clearly; only a real disabled state fades.
        disabled && !loading && styles.disabled,
        style,
      ]}>
      {loading ? (
        // Shared loading motion of every button (kokonutui switch-button: sun folding into a moon).
        <SwitchLoader color={textColor} background={variant === "plain" ? tokens.background : backgroundColor} />
      ) : (
        <View style={styles.content}>
          {icon && <Ionicons name={icon} size={compact ? 16 : 18} color={textColor} />}
          <Text style={[styles.label, compact && styles.compactLabel, { color: textColor }]} numberOfLines={2}>
            {label}
          </Text>
        </View>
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
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs },
  pressed: {
    opacity: 0.85,
  },
  pressedScale: {
    transform: [{ scale: 0.97 }],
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
    // GYM-228: 44 pt touch target.
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
