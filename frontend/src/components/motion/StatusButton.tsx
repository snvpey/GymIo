import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, LayoutChangeEvent, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export type ProcessStatus = "idle" | "loading" | "success" | "error";

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Turns a react-query mutation (or any pending/success/error trio) into the badge's status, and
 * keeps "success"/"error" on screen for a moment before going back to idle.
 */
export function useProcessStatus({
  isPending,
  isSuccess,
  isError,
  submittedAt,
}: {
  isPending: boolean;
  isSuccess: boolean;
  isError: boolean;
  submittedAt: number;
}): ProcessStatus {
  const [status, setStatus] = useState<ProcessStatus>("idle");

  useEffect(() => {
    if (isPending) {
      setStatus("loading");
      return undefined;
    }
    if (!submittedAt) return undefined;
    if (isSuccess || isError) {
      setStatus(isSuccess ? "success" : "error");
      const timer = setTimeout(() => setStatus("idle"), isSuccess ? 1800 : 2600);
      return () => clearTimeout(timer);
    }
    setStatus("idle");
    return undefined;
  }, [isPending, isSuccess, isError, submittedAt]);

  return status;
}

/**
 * Multi-state badge button (motion.dev vue-multi-state-badge) for actions that wait on the
 * backend: idle → loading (spinning arc) → success (check pops in) or error (icon shakes). The
 * pill resizes smoothly to each state's label, and the content crossfades vertically.
 */
export function StatusButton({
  status,
  onPress,
  label,
  loadingLabel,
  successLabel,
  errorLabel,
  icon,
  variant = "primary",
  fullWidth,
  disabled,
  style,
  testID,
}: {
  status: ProcessStatus;
  onPress: () => void;
  label: string;
  loadingLabel: string;
  successLabel: string;
  errorLabel: string;
  icon?: IoniconName;
  variant?: "primary" | "secondary";
  fullWidth?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const [widths, setWidths] = useState<Partial<Record<ProcessStatus, number>>>({});
  const width = useRef(new Animated.Value(0)).current;
  const widthReady = useRef(false);
  const swap = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const previous = useRef<ProcessStatus>(status);

  const background =
    status === "error" ? tokens.error : variant === "primary" ? tokens.accent : tokens.surfaceSecondary;
  const foreground = status === "error" ? "#FFFFFF" : variant === "primary" ? tokens.onAccent : tokens.textPrimary;

  const labels: Record<ProcessStatus, string> = {
    idle: label,
    loading: loadingLabel,
    success: successLabel,
    error: errorLabel,
  };

  useEffect(() => {
    const target = widths[status];
    if (fullWidth || target === undefined) return;
    if (!widthReady.current || reducedMotion) {
      width.setValue(target);
      widthReady.current = true;
      return;
    }
    Animated.spring(width, { toValue: target, damping: 18, stiffness: 200, useNativeDriver: false }).start();
  }, [status, widths, fullWidth, reducedMotion, width]);

  useEffect(() => {
    if (previous.current === status) return;
    previous.current = status;
    if (status === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (status === "error") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    if (reducedMotion) return;
    swap.setValue(0);
    Animated.timing(swap, { toValue: 1, duration: 260, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true }).start();
    if (status === "success") {
      pop.setValue(0.3);
      Animated.spring(pop, { toValue: 1, damping: 8, stiffness: 260, useNativeDriver: true }).start();
    }
    if (status === "error") {
      Animated.sequence(
        [1, -1, 0.6, -0.6, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 55, useNativeDriver: true })),
      ).start();
    }
  }, [status, reducedMotion, swap, pop, shake]);

  useEffect(() => {
    if (status !== "loading" || reducedMotion) return;
    spin.setValue(0);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [status, reducedMotion, spin]);

  const measure = (key: ProcessStatus) => (event: LayoutChangeEvent) => {
    const measured = Math.ceil(event.nativeEvent.layout.width);
    setWidths((current) => (current[key] === measured ? current : { ...current, [key]: measured }));
  };

  const renderIcon = (state: ProcessStatus) => {
    if (state === "loading") {
      return (
        <Animated.View
          style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>
          <Svg width={16} height={16} viewBox="0 0 16 16">
            <Circle cx={8} cy={8} r={6} stroke={foreground} strokeOpacity={0.25} strokeWidth={2} fill="none" />
            <Circle cx={8} cy={8} r={6} stroke={foreground} strokeWidth={2} strokeLinecap="round" strokeDasharray={[10, 40]} fill="none" />
          </Svg>
        </Animated.View>
      );
    }
    if (state === "success") {
      return (
        <Animated.View style={{ transform: [{ scale: pop }] }}>
          <Ionicons name="checkmark-circle" size={17} color={foreground} />
        </Animated.View>
      );
    }
    if (state === "error") return <Ionicons name="alert-circle" size={17} color={foreground} />;
    return icon ? <Ionicons name={icon} size={16} color={foreground} /> : null;
  };

  const content = (state: ProcessStatus) => (
    <>
      {renderIcon(state)}
      <Text style={[styles.label, { color: foreground }]} numberOfLines={1}>
        {labels[state]}
      </Text>
    </>
  );

  const translateY = swap.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  const shakeX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] });
  const busy = status === "loading";

  return (
    <View style={[fullWidth ? styles.fullWidth : styles.inline, style]}>
      {/* Hidden copies measure each state's natural width so the pill can morph between them. */}
      {!fullWidth && (
        <View style={styles.measureLayer} pointerEvents="none">
          {(Object.keys(labels) as ProcessStatus[]).map((state) => (
            <View key={state} onLayout={measure(state)} style={[styles.pill, styles.measured]}>
              {content(state)}
            </View>
          ))}
        </View>
      )}
      <Animated.View style={{ transform: [{ translateX: shakeX }] }}>
        <Animated.View style={[!fullWidth && widthReady.current ? { width } : null]}>
          <Pressable
            testID={testID}
            onPress={onPress}
            disabled={disabled || busy}
            accessibilityRole="button"
            accessibilityLabel={labels[status]}
            accessibilityState={{ disabled: !!disabled, busy }}
            accessibilityLiveRegion="polite"
            style={({ pressed }) => [
              styles.pill,
              { backgroundColor: background },
              fullWidth && styles.pillFull,
              pressed && styles.pressed,
              disabled && styles.disabled,
            ]}>
            <Animated.View style={[styles.contentRow, { opacity: swap, transform: [{ translateY }] }]}>
              {content(status)}
            </Animated.View>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { alignSelf: "flex-start" },
  fullWidth: { alignSelf: "stretch" },
  measureLayer: { position: "absolute", opacity: 0, flexDirection: "row", left: -9999 },
  measured: { position: "absolute" },
  pill: {
    minHeight: 44,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    overflow: "hidden",
  },
  pillFull: { minHeight: 50, borderRadius: radius.md },
  contentRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  label: { fontSize: 15, fontWeight: "600" },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.4 },
});
