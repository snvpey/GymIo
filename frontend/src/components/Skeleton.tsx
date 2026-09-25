import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, ViewStyle } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";

/** A pulsing placeholder block - the shared primitive behind every skeleton loading state (item
 * 4: a loading animation that hints at the content's shape, instead of a bare spinner floating
 * in blank space). Pure Animated (opacity, useNativeDriver) - no reanimated dependency. */
export function SkeletonBlock({ style }: { style?: ViewStyle | ViewStyle[] }) {
  const { tokens } = useTheme();
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return <Animated.View style={[styles.base, { backgroundColor: tokens.surfaceSecondary, opacity }, style]} />;
}

const styles = StyleSheet.create({
  base: { borderRadius: 8 },
});
