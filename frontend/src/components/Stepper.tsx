import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";

/**
 * GYM-236: a number chosen with − and + (44 pt targets) instead of a free text field, so the value
 * always stays in its range. VoiceOver reads it as an adjustable control (swipe up or down).
 */
export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  format = (n: number) => String(n),
  accessibilityLabel,
  testID,
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (n: number) => string;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const canDecrease = value - step >= min;
  const canIncrease = value + step <= max;
  const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));

  return (
    <View
      testID={testID}
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: format(value) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => set(event.nativeEvent.actionName === "increment" ? value + step : value - step)}>
      <Pressable
        testID={testID ? `${testID}-decrease` : undefined}
        onPress={() => set(value - step)}
        disabled={!canDecrease}
        accessibilityLabel={t("common.decrease")}
        style={({ pressed }) => [styles.button, { backgroundColor: tokens.surfaceSecondary }, (!canDecrease || pressed) && styles.dim]}>
        <Ionicons name="remove" size={20} color={tokens.textPrimary} />
      </Pressable>
      <Text testID={testID ? `${testID}-value` : undefined} style={[styles.value, { color: tokens.textPrimary }]}>
        {format(value)}
      </Text>
      <Pressable
        testID={testID ? `${testID}-increase` : undefined}
        onPress={() => set(value + step)}
        disabled={!canIncrease}
        accessibilityLabel={t("common.increase")}
        style={({ pressed }) => [styles.button, { backgroundColor: tokens.surfaceSecondary }, (!canIncrease || pressed) && styles.dim]}>
        <Ionicons name="add" size={20} color={tokens.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.xs },
  button: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  value: { ...typography.headline, minWidth: 72, textAlign: "center", fontVariant: ["tabular-nums"] },
  dim: { opacity: 0.4 },
});
