import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const HOLD_MS = 2600;
const TRANSITION_MS = 280;
const SLIDE_DISTANCE = 16;

export interface FrequencyStat {
  label: string;
  value: string;
}

/**
 * Odometer-style rotating stat badge (item 14 - "combien de log a la semaine/au mois/a l'année/en
 * moyenne par semaine"): loops through `stats` on a timer, the current one sliding down and
 * fading out while the next slides down in from above, on repeat for as long as the component is
 * mounted - it never settles on a final stat.
 */
export function FrequencyTicker({ stats }: { stats: FrequencyStat[] }) {
  const { tokens } = useTheme();
  const [index, setIndex] = useState(0);
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (stats.length <= 1) return;
    const interval = setInterval(() => {
      Animated.parallel([
        Animated.timing(translateY, { toValue: SLIDE_DISTANCE, duration: TRANSITION_MS, easing: EASE_OUT, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: TRANSITION_MS, easing: EASE_OUT, useNativeDriver: true }),
      ]).start(() => {
        setIndex((current) => (current + 1) % stats.length);
        translateY.setValue(-SLIDE_DISTANCE);
        Animated.parallel([
          Animated.timing(translateY, { toValue: 0, duration: TRANSITION_MS, easing: EASE_OUT, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 1, duration: TRANSITION_MS, easing: EASE_OUT, useNativeDriver: true }),
        ]).start();
      });
    }, HOLD_MS);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.length]);

  if (stats.length === 0) return null;
  const current = stats[Math.min(index, stats.length - 1)];

  return (
    <View style={[styles.track, { backgroundColor: tokens.surfaceSecondary }]}>
      <Animated.View style={{ opacity, transform: [{ translateY }], alignItems: "center" }}>
        <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{current.value}</Text>
        <Text style={{ color: tokens.textSecondary, ...typography.caption, marginTop: 2 }}>{current.label}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 64,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
