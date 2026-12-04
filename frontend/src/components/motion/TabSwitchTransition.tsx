import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleProp, ViewStyle } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/**
 * Content half of the "smooth tab" pattern: when `index` changes, the new content slides in from
 * the side of the tab that was tapped (right when moving forward, left when moving back) while it
 * fades in. Pairs with SegmentedControl's sliding thumb.
 */
export function TabSwitchTransition({
  index,
  children,
  style,
}: {
  index: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const previousIndex = useRef(index);
  const opacity = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (previousIndex.current === index) return;
    const direction = index > previousIndex.current ? 1 : -1;
    previousIndex.current = index;
    if (reducedMotion) return;
    opacity.setValue(0);
    translateX.setValue(direction * 28);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 260, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 340, easing: EASE_OUT, useNativeDriver: true }),
    ]).start();
  }, [index, reducedMotion, opacity, translateX]);

  return <Animated.View style={[style, { opacity, transform: [{ translateX }] }]}>{children}</Animated.View>;
}
