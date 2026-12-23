import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { SkeletonBlock } from "@/components/Skeleton";

export interface ProfileCounter {
  key: string;
  testID: string;
  /** null or undefined: not known or not shown by its owner, so the counter is left out (never 0). */
  value: number | null | undefined;
  /** Word under the number, already in the right plural (« abonnés »). */
  label: string;
  /** Read out by VoiceOver (« 12 abonnés, 2 de plus sur 7 jours »). */
  accessibilityLabel: string;
  /** Skeleton while the value is loading. */
  loading?: boolean;
  onPress?: () => void;
  /** Small extra next to the number (change over 7 days). */
  accessory?: React.ReactNode;
}

/**
 * Counters of a profile (GYM-234), like Strava, Instagram and TikTok: a big number with its word
 * under it, side by side, each opening its list. A counter without a value is not drawn at all.
 */
export function ProfileCounters({ counters, testID }: { counters: ProfileCounter[]; testID?: string }) {
  const { tokens } = useTheme();
  const shown = counters.filter((counter) => counter.loading || (counter.value !== null && counter.value !== undefined));
  if (shown.length === 0) return null;

  return (
    <View testID={testID} style={styles.row}>
      {shown.map((counter) => (
        <Pressable
          key={counter.key}
          testID={counter.testID}
          onPress={counter.onPress}
          disabled={!counter.onPress || counter.loading}
          accessibilityRole={counter.onPress ? "button" : "text"}
          accessibilityLabel={counter.accessibilityLabel}
          style={({ pressed }) => [styles.counter, pressed && styles.pressed]}>
          {counter.loading ? (
            <SkeletonBlock style={styles.skeleton} />
          ) : (
            <View style={styles.numberRow}>
              <CountUpNumber
                testID={`${counter.testID}-value`}
                value={counter.value}
                style={{ color: tokens.textPrimary, ...typography.title }}
              />
              {counter.accessory}
            </View>
          )}
          <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
            {counter.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "center", alignSelf: "stretch" },
  counter: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 2 },
  numberRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  skeleton: { width: 36, height: 24, borderRadius: radius.sm },
  pressed: { opacity: 0.7 },
});
