import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * Page loader (kokonutui loader): three concentric arcs turning at different speeds and in
 * opposite directions around the app's loading message, which breathes gently. Grayscale on
 * purpose (PRODUCT.md palette).
 */
export function OrbitLoader({ size = 64, title, subtitle }: { size?: number; title?: string; subtitle?: string }) {
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const spin = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) return;
    const spinLoop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }));
    const breatheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    spinLoop.start();
    breatheLoop.start();
    return () => {
      spinLoop.stop();
      breatheLoop.stop();
    };
  }, [reducedMotion, spin, breathe]);

  const rings = [
    { r: 44, width: 5, dash: [70, 210], turns: 1, opacity: 1 },
    { r: 33, width: 4, dash: [45, 160], turns: -1.5, opacity: 0.6 },
    { r: 22, width: 3, dash: [30, 110], turns: 2, opacity: 0.35 },
  ];

  return (
    <View style={styles.loader} accessibilityRole="progressbar" accessibilityLabel={title}>
      <View style={{ width: size, height: size }}>
        {rings.map((ring) => {
          const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${360 * ring.turns}deg`] });
          return (
            <Animated.View key={ring.r} style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}>
              <Svg width={size} height={size} viewBox="0 0 100 100">
                <Circle
                  cx={50}
                  cy={50}
                  r={ring.r}
                  stroke={tokens.textPrimary}
                  strokeOpacity={ring.opacity}
                  strokeWidth={ring.width}
                  strokeLinecap="round"
                  strokeDasharray={ring.dash}
                  fill="none"
                />
              </Svg>
            </Animated.View>
          );
        })}
      </View>
      {title && (
        <Animated.Text
          style={[
            styles.title,
            { color: tokens.textPrimary, opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) },
          ]}>
          {title}
        </Animated.Text>
      )}
      {subtitle && <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>{subtitle}</Text>}
    </View>
  );
}

/**
 * Progress bar (Radix progress, motion.dev vue-radix-progress): the indicator is a full-width bar
 * slid in from the left, so filling is a native-driver translateX. Without `value` it is
 * indeterminate: a short segment sweeps across the track in a loop.
 */
export function ProgressBar({ value, height = 4 }: { value?: number; height?: number }) {
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const fill = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const indeterminate = value === undefined;

  useEffect(() => {
    if (indeterminate) return;
    const clamped = Math.max(0, Math.min(100, value));
    Animated.spring(fill, { toValue: clamped, damping: 20, stiffness: 120, useNativeDriver: true }).start();
  }, [value, indeterminate, fill]);

  useEffect(() => {
    if (!indeterminate || reducedMotion) return;
    sweep.setValue(0);
    const loop = Animated.loop(
      Animated.timing(sweep, { toValue: 1, duration: 1300, easing: Easing.bezier(0.65, 0, 0.35, 1), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [indeterminate, reducedMotion, sweep]);

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  const translateX = indeterminate
    ? sweep.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.4, width] })
    : fill.interpolate({ inputRange: [0, 100], outputRange: [-width, 0] });

  return (
    <View
      onLayout={onLayout}
      accessibilityRole="progressbar"
      accessibilityValue={indeterminate ? undefined : { min: 0, max: 100, now: Math.round(value) }}
      style={[styles.track, { height, borderRadius: height / 2, backgroundColor: tokens.surfaceSecondary }]}>
      {width > 0 && (
        <Animated.View
          style={{
            width: indeterminate ? width * 0.4 : width,
            height,
            borderRadius: height / 2,
            backgroundColor: tokens.textPrimary,
            transform: [{ translateX }],
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { alignItems: "center", justifyContent: "center", gap: spacing.md },
  title: { fontSize: typography.callout.fontSize, fontWeight: "600", textAlign: "center" },
  subtitle: { fontSize: typography.caption.fontSize, textAlign: "center", marginTop: -spacing.sm },
  track: { width: "100%", overflow: "hidden", borderRadius: radius.pill },
});
