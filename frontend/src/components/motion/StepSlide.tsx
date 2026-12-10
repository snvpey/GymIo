import React, { useEffect, useRef } from "react";
import { Animated, Easing, ViewStyle } from "react-native";
import { isReducedMotion } from "@/hooks/useReducedMotion";

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const DISTANCE = 48;

/**
 * Slide direction: a step of a multi-step flow enters from the side it comes from. Going forward
 * it slides in from the right, going back from the left, so the motion matches where the user
 * is heading. Remount it (key={step}) on every step change.
 */
export function StepSlide({
  direction,
  children,
  style,
}: {
  /** 1 = next step (enters from the right), -1 = previous step (enters from the left). */
  direction: 1 | -1;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const still = useRef(isReducedMotion()).current;
  const opacity = useRef(new Animated.Value(still ? 1 : 0)).current;
  const translateX = useRef(new Animated.Value(still ? 0 : DISTANCE * direction)).current;

  useEffect(() => {
    if (still) return;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 260, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 380, easing: EASE_OUT, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Animated.View style={[style, { opacity, transform: [{ translateX }] }]}>{children}</Animated.View>;
}
