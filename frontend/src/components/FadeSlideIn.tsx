import React, { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { isReducedMotion } from "@/hooks/useReducedMotion";

// Deceleration curve (fast start, soft landing) instead of the previous default easing, so this
// matches the same "ease-out" feel used for the splash -> app handoff (item 4).
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** Staggered entrance wrapper — fade + slight upward slide, delayed by `index` for list/section
 * reveals. `startDelay` adds a further flat delay on top of the `index` stagger — used by
 * App.tsx to time the Home screen's rise so it plays underneath/alongside the splash's exit
 * instead of finishing before the splash even starts fading away (item 16). `duration` lets
 * that same top-level usage run a slower, smoother glide than the default list-item timing. */
export function FadeSlideIn({
  children,
  index = 0,
  distance = 12,
  duration = 320,
  startDelay = 0,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  distance?: number;
  duration?: number;
  startDelay?: number;
  style?: object;
}) {
  // Read once at mount: with "reduce motion" on, content just appears in place (GYM-123).
  const still = useRef(isReducedMotion()).current;
  const opacity = useRef(new Animated.Value(still ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(still ? 0 : distance)).current;

  useEffect(() => {
    if (still) return;
    const delay = startDelay + index * 60;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, delay, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration, delay, easing: EASE_OUT, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>{children}</Animated.View>;
}
