import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { SwitchLoader } from "./SwitchLoader";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { radius, spacing } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { APPLE_HEALTH_PINK } from "@/theme/fixedColors";
import { useTheme } from "@/theme/ThemeProvider";

const PARTICLES = 16;

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Attract button (kokonutui attract-button): a cloud of small particles drifts around the button;
 * pressing it pulls them all into its center like a magnet, releasing lets them float back.
 * Used for "Connecter Apple Santé" - the data streaming into GymIo.
 */
export function AttractButton({
  label,
  onPress,
  icon = "heart",
  loading,
  disabled,
  particleColor = APPLE_HEALTH_PINK,
  background,
  foreground,
}: {
  label: string;
  onPress: () => void;
  icon?: IoniconName;
  loading?: boolean;
  disabled?: boolean;
  particleColor?: string;
  background?: string;
  foreground?: string;
}) {
  // GYM-189: by default the button follows the theme (accent background, its readable text color).
  const { tokens } = useTheme();
  const buttonBackground = background ?? tokens.accent;
  const buttonForeground = foreground ?? tokens.onAccent;
  const reducedMotion = useReducedMotion();
  const attract = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;

  // Fixed pseudo-random layout so particles don't jump around between renders.
  const particles = useMemo(
    () =>
      Array.from({ length: PARTICLES }, (_, index) => {
        const angle = (index / PARTICLES) * Math.PI * 2 + (index % 3) * 0.4;
        const distanceX = 120 + ((index * 37) % 50);
        const distanceY = 34 + ((index * 23) % 18);
        return {
          x: Math.cos(angle) * distanceX,
          y: Math.sin(angle) * distanceY,
          size: 3 + (index % 3),
          phase: (index % 5) / 5,
        };
      }),
    [],
  );

  useEffect(() => {
    if (reducedMotion) return;
    const loop = Animated.loop(
      Animated.timing(drift, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [reducedMotion, drift]);

  // While the request runs, the particles stay gathered (data "flowing in").
  useEffect(() => {
    if (loading) {
      Animated.spring(attract, { toValue: 1, damping: 14, stiffness: 120, useNativeDriver: true }).start();
    }
  }, [loading, attract]);

  const pullIn = () => {
    if (disabled || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    Animated.spring(attract, { toValue: 1, damping: 12, stiffness: 140, useNativeDriver: true }).start();
  };
  const letGo = () => {
    if (loading) return;
    Animated.spring(attract, { toValue: 0, damping: 10, stiffness: 90, useNativeDriver: true }).start();
  };

  const buttonScale = attract.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] });

  return (
    <View style={styles.wrapper}>
      {!reducedMotion &&
        particles.map((particle, index) => {
          // A small circle traced over the loop, mirrored for half the particles so they don't all
          // move in step.
          const direction = particle.phase >= 0.5 ? 1 : -1;
          const wobbleX = drift.interpolate({
            inputRange: [0, 0.25, 0.5, 0.75, 1],
            outputRange: [4, 0, -4, 0, 4].map((v) => v * direction),
          });
          const wobbleY = drift.interpolate({
            inputRange: [0, 0.25, 0.5, 0.75, 1],
            outputRange: [0, 4, 0, -4, 0],
          });
          const translateX = Animated.add(
            attract.interpolate({ inputRange: [0, 1], outputRange: [particle.x, 0] }),
            wobbleX,
          );
          const translateY = Animated.add(
            attract.interpolate({ inputRange: [0, 1], outputRange: [particle.y, 0] }),
            wobbleY,
          );
          const opacity = attract.interpolate({ inputRange: [0, 0.85, 1], outputRange: [0.55, 0.9, 0] });
          return (
            <Animated.View
              key={index}
              pointerEvents="none"
              style={[
                styles.particle,
                {
                  width: particle.size,
                  height: particle.size,
                  borderRadius: particle.size / 2,
                  backgroundColor: particleColor,
                  opacity,
                  transform: [{ translateX }, { translateY }],
                },
              ]}
            />
          );
        })}
      <Animated.View style={{ width: "100%", transform: [{ scale: buttonScale }] }}>
        <Pressable
          onPressIn={pullIn}
          onPressOut={letGo}
          onPress={onPress}
          disabled={disabled || loading}
          accessibilityRole="button"
          accessibilityState={{ disabled: !!disabled, busy: !!loading }}
          style={[styles.button, { backgroundColor: buttonBackground }, disabled && styles.disabled]}>
          {loading ? (
            <SwitchLoader color={buttonForeground} background={buttonBackground} size={18} />
          ) : (
            <Ionicons name={icon} size={18} color={particleColor} />
          )}
          <Text style={[styles.label, { color: buttonForeground }]} numberOfLines={1}>
            {label}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: "center", justifyContent: "center", paddingVertical: spacing.lg, overflow: "visible" },
  particle: { position: "absolute" },
  button: {
    minHeight: 52,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  disabled: { opacity: 0.5 },
  label: { fontSize: 15, fontWeight: "700" },
});
