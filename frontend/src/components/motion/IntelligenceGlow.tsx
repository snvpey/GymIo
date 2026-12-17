import React, { useEffect, useId, useRef, useState } from "react";
import { Animated, Easing, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useReducedMotion } from "@/hooks/useReducedMotion";

// Apple Intelligence / Siri glow palette (motion.dev apple-intelligence example). Only used around
// the AI workout generator, so the rest of the app keeps its grayscale identity.
const GLOW_COLORS = ["#BC82F3", "#F5B9EA", "#8D9FFF", "#FF6778", "#FFBA71", "#C686FF", "#BC82F3"];

/**
 * Wraps a block in a slowly rotating multicolor border with a soft halo, the way Apple
 * Intelligence lights up the screen edge. `active` turns it up (faster spin, thicker, brighter)
 * while the backend is generating; when idle it stays as a calm, thin outline.
 */
export function IntelligenceGlow({
  children,
  active = false,
  borderRadius = 16,
  thickness = 2,
  innerBackground,
  fill = false,
  style,
}: {
  children: React.ReactNode;
  active?: boolean;
  borderRadius?: number;
  thickness?: number;
  innerBackground: string;
  /** Makes the content fill the wrapper's height, for a glowing button next to a taller sibling. */
  fill?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const gradientId = `glow${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const rotation = useRef(new Animated.Value(0)).current;
  const intensity = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) return;
    rotation.setValue(0);
    const loop = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: active ? 2200 : 6000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, reducedMotion, rotation]);

  useEffect(() => {
    Animated.timing(intensity, { toValue: active ? 1 : 0, duration: 400, useNativeDriver: true }).start();
  }, [active, intensity]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) setSize({ width, height });
  };

  // The gradient square must cover the box at every angle: its side is the box's diagonal.
  const diagonal = Math.ceil(Math.sqrt(size.width ** 2 + size.height ** 2)) + HALO * 4;
  const rotate = rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const haloOpacity = intensity.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.75] });

  const gradient = (
    <Svg width={diagonal} height={diagonal}>
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          {GLOW_COLORS.map((color, index) => (
            <Stop key={`${color}${index}`} offset={index / (GLOW_COLORS.length - 1)} stopColor={color} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={diagonal} height={diagonal} fill={`url(#${gradientId})`} />
    </Svg>
  );

  // `offset` re-centres the square inside a container that is larger than the box (the halo).
  const rotatingLayer = (offset: number) =>
    size.width > 0 && (
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: diagonal,
          height: diagonal,
          left: (size.width - diagonal) / 2 + offset,
          top: (size.height - diagonal) / 2 + offset,
          transform: [{ rotate }],
        }}>
        {gradient}
      </Animated.View>
    );

  return (
    <View style={style}>
      {/* Halo: same gradient, slightly larger and faded, outside the clipped border. */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.halo, { borderRadius: borderRadius + 6, opacity: haloOpacity }]}>
        <View style={[StyleSheet.absoluteFill, { borderRadius: borderRadius + 6, overflow: "hidden" }]}>{rotatingLayer(HALO)}</View>
      </Animated.View>
      <View onLayout={onLayout} style={[{ borderRadius, padding: thickness, overflow: "hidden" }, fill && styles.fill]}>
        {rotatingLayer(0)}
        <View style={[{ borderRadius: Math.max(0, borderRadius - thickness), backgroundColor: innerBackground, overflow: "hidden" }, fill && styles.fill]}>
          {children}
        </View>
      </View>
    </View>
  );
}

const HALO = 5;

const styles = StyleSheet.create({
  halo: { top: -HALO, left: -HALO, right: -HALO, bottom: -HALO },
  fill: { flexGrow: 1 },
});
