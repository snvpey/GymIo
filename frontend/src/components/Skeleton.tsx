import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, ViewStyle } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { radius } from "@/theme/tokens";

/** A pulsing placeholder block - the shared primitive behind every skeleton loading state (item
 * 4: a loading animation that hints at the content's shape, instead of a bare spinner floating
 * in blank space). Pure Animated (opacity, useNativeDriver) - no reanimated dependency. With the
 * system "reduce motion" setting on, the block stays still (GYM-123). */
export function SkeletonBlock({ style }: { style?: ViewStyle | ViewStyle[] }) {
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(0.6);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reducedMotion]);

  return <Animated.View testID="skeleton-block" style={[styles.base, { backgroundColor: tokens.surfaceSecondary, opacity }, style]} />;
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md },
});
