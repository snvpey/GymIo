import React, { useRef, useState } from "react";
import { Animated, PanResponder, Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { MEDIA_OVERLAY, ON_MEDIA } from "@/theme/fixedColors";

interface Touch {
  pageX: number;
  pageY: number;
}

function touchDistance(touches: Touch[]): number {
  const [a, b] = touches;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/**
 * Pinch-to-zoom wrapper with no new native dependency (no gesture-handler/reanimated in this
 * project - see package.json) - a hand-rolled two-finger PanResponder scaling `children` via the
 * core `Animated` API. Deliberately only claims the responder for a genuine 2-finger touch
 * (`touches.length === 2`): a single-finger tap always falls through untouched to whatever's
 * underneath (e.g. a muscle-region hit target in BodyMap), so this never steals taps from the
 * anatomical diagrams it wraps.
 *
 * Added for the "possibilité de zoom et dézoom sur l'appli pour un meilleur rendu" request - the
 * muscle body diagrams are the one place in the app detailed enough that a closer look helps, so
 * zoom lives here rather than as an app-wide (OS-level) capability no app can actually grant.
 */
export function PinchZoomView({
  children,
  style,
  minScale = 1,
  maxScale = 3.5,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  minScale?: number;
  maxScale?: number;
}) {
  const { tokens } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const currentScale = useRef(1);
  const gestureStartDistance = useRef<number | null>(null);
  const gestureStartScale = useRef(1);
  const [isZoomed, setIsZoomed] = useState(false);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) => evt.nativeEvent.touches.length === 2,
      onMoveShouldSetPanResponder: (evt) => evt.nativeEvent.touches.length === 2,
      onPanResponderGrant: (evt) => {
        if (evt.nativeEvent.touches.length === 2) {
          gestureStartDistance.current = touchDistance(evt.nativeEvent.touches as unknown as Touch[]);
          gestureStartScale.current = currentScale.current;
        }
      },
      onPanResponderMove: (evt) => {
        if (evt.nativeEvent.touches.length === 2 && gestureStartDistance.current) {
          const distance = touchDistance(evt.nativeEvent.touches as unknown as Touch[]);
          const ratio = distance / gestureStartDistance.current;
          const next = Math.min(maxScale, Math.max(minScale, gestureStartScale.current * ratio));
          currentScale.current = next;
          scale.setValue(next);
          setIsZoomed(next > minScale + 0.05);
        }
      },
      onPanResponderRelease: () => {
        gestureStartDistance.current = null;
      },
      onPanResponderTerminate: () => {
        gestureStartDistance.current = null;
      },
    })
  ).current;

  const resetZoom = () => {
    currentScale.current = minScale;
    setIsZoomed(false);
    Animated.spring(scale, { toValue: minScale, useNativeDriver: true }).start();
  };

  return (
    <View style={style}>
      <View {...panResponder.panHandlers}>
        <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
      </View>
      {isZoomed && (
        <Pressable
          onPress={resetZoom}
          hitSlop={8}
          style={[styles.resetButton, { backgroundColor: MEDIA_OVERLAY, borderColor: tokens.separator }]}>
          <Ionicons name="contract-outline" size={16} color={ON_MEDIA} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  resetButton: {
    position: "absolute",
    right: 10,
    top: 10,
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
});
