import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Centered animated badge, replacing plain confirmation text - originally just "saved
 * successfully" (checkmark), now also reused for "workout démarré" (play icon) so starting a
 * session gets the same clear, brief visual confirmation instead of no feedback at all.
 * Auto-dismisses.
 */
export function SuccessOverlay({
  visible,
  onDone,
  icon = "checkmark",
  color,
}: {
  visible: boolean;
  onDone: () => void;
  icon?: IoniconName;
  color?: string;
}) {
  const { tokens } = useTheme();
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
        scale.setValue(0);
        onDone();
      });
    }, 1100);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  return (
    <Animated.View style={[styles.backdrop, { opacity }]} pointerEvents="none">
      <Animated.View style={[styles.badge, { backgroundColor: color ?? tokens.success, transform: [{ scale }] }]}>
        <Ionicons name={icon} size={40} color={tokens.onAccent} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.15)",
  },
  badge: {
    width: 84,
    height: 84,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
});
