import React, { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";

// Deceleration curve (fast start, soft landing) instead of the previous default easing, so this
// matches the same "ease-out" feel used for the splash -> app handoff (item 4).
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** Staggered entrance wrapper — fade + slight upward slide, delayed by `index` for list/section reveals. */
export function FadeSlideIn({
  children,
  index = 0,
  distance = 12,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  distance?: number;
  style?: object;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(distance)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 320, delay: index * 60, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 320, delay: index * 60, easing: EASE_OUT, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>{children}</Animated.View>;
}
