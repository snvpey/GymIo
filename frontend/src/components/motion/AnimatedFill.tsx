import React, { useEffect, useRef } from "react";
import { Animated, StyleProp, ViewStyle } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * GYM-236: fill of a gauge or a progress bar that grows to `ratio` (0..1) instead of appearing at
 * its final width. Starts from 0 on first display; instant with Réduire les animations.
 */
export function AnimatedFill({
  ratio,
  color,
  style,
  testID,
}: {
  ratio: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reducedMotion = useReducedMotion();
  const target = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  const value = useRef(new Animated.Value(reducedMotion ? target : 0)).current;
  useEffect(() => {
    if (reducedMotion) {
      value.setValue(target);
      return;
    }
    Animated.timing(value, { toValue: target, duration: 450, useNativeDriver: false }).start();
  }, [target, reducedMotion, value]);
  const width = value.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  return <Animated.View testID={testID} style={[{ height: "100%", backgroundColor: color }, style, { width }]} />;
}
