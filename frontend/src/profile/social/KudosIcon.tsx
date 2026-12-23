import React, { useEffect, useRef } from "react";
import { Animated } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * GYM-238: the Bravo flame. Once given it turns positive and bumps up a little (no bump with
 * Réduire les animations, none when the screen opens on a Bravo already given).
 */
export function KudosIcon({ given, size = 20, testID }: { given: boolean; size?: number; testID?: string }) {
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const previous = useRef(given);

  useEffect(() => {
    const justGiven = given && !previous.current;
    previous.current = given;
    if (!justGiven || reducedMotion) return;
    scale.setValue(0.7);
    Animated.spring(scale, { toValue: 1, damping: 7, stiffness: 300, useNativeDriver: true }).start();
  }, [given, reducedMotion, scale]);

  return (
    <Animated.View testID={testID} style={{ transform: [{ scale }] }}>
      <Ionicons name={given ? "flame" : "flame-outline"} size={size} color={given ? tokens.positive : tokens.textPrimary} />
    </Animated.View>
  );
}
