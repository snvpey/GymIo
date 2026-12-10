import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";

const LEVELS = [
  { color: "#e5484d", labelKey: "auth.passwordStrengthVeryWeak" },
  { color: "#f5a524", labelKey: "auth.passwordStrengthWeak" },
  { color: "#f5d90a", labelKey: "auth.passwordStrengthMedium" },
  { color: "#7ce38b", labelKey: "auth.passwordStrengthStrong" },
  { color: "#23845b", labelKey: "auth.passwordStrengthVeryStrong" },
];

/** 0-4 score from length + character variety. Not a real entropy estimate - just enough signal
 * to nudge the user past the bare 8-character minimum the backend requires (item 2). */
export function computePasswordStrength(password: string): number {
  if (password.length === 0) return 0;
  let criteria = 0;
  if (password.length >= 8) criteria += 1;
  if (password.length >= 12) criteria += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) criteria += 1;
  if (/[0-9]/.test(password)) criteria += 1;
  if (/[^A-Za-z0-9]/.test(password)) criteria += 1;
  return Math.min(criteria, LEVELS.length - 1);
}

/** Green-to-red segmented gauge shown under the password field on the registration form. */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const score = useMemo(() => computePasswordStrength(password), [password]);

  if (password.length === 0) return null;
  const level = LEVELS[score];

  return (
    <View style={{ gap: spacing.xs, width: "100%" }}>
      <View style={styles.segmentsRow}>
        {LEVELS.map((_, index) => (
          <View key={index} style={[styles.segment, { backgroundColor: index <= score ? level.color : tokens.surfaceSecondary }]} />
        ))}
      </View>
      <Text style={{ color: level.color, fontSize: 12, fontWeight: "600" }}>{t(level.labelKey)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  segmentsRow: { flexDirection: "row", gap: 4, width: "100%" },
  segment: { flex: 1, height: 4, borderRadius: radius.pill },
});
