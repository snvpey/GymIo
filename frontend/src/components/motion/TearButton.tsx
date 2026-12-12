import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { SwitchLoader } from "./SwitchLoader";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ON_DANGER, ON_DANGER_CHIP } from "@/theme/fixedColors";

const HOLES = 6;
const STUB_WIDTH = 78;
const TEAR_DISTANCE = 70;

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Confirm button you tear off like a ticket stub (kokonutui tear-button). Drag the stub to the
 * right: the perforation gives way hole by hole, then the stub flies off and the ticket shows the
 * confirmed state. A simple tap tears it automatically, so it never blocks anyone who doesn't want
 * to drag. Used for sign-up, sign-in and sign-out.
 *
 * `resetSignal`: change it (e.g. after a failed login) to print a fresh stub.
 */
export function TearButton({
  label,
  description,
  stubLabel,
  confirmedLabel,
  confirmedDescription,
  icon = "log-in-outline",
  onConfirm,
  disabled,
  loading,
  tone = "default",
  resetSignal,
  testID,
}: {
  label: string;
  description?: string;
  stubLabel: string;
  confirmedLabel: string;
  confirmedDescription?: string;
  icon?: IoniconName;
  onConfirm: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: "default" | "danger";
  resetSignal?: number;
  testID?: string;
}) {
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const [torn, setTorn] = useState(false);
  const drag = useRef(new Animated.Value(0)).current; // 0..TEAR_DISTANCE while dragging
  const flight = useRef(new Animated.Value(0)).current; // 0 = attached, 1 = gone
  const shake = useRef(new Animated.Value(0)).current;
  const tornRef = useRef(false);
  const lastHole = useRef(-1);

  const paper = tone === "danger" ? tokens.error : tokens.accent;
  const ink = tone === "danger" ? ON_DANGER : tokens.onAccent;

  useEffect(() => {
    if (resetSignal === undefined) return;
    tornRef.current = false;
    lastHole.current = -1;
    setTorn(false);
    drag.setValue(0);
    flight.setValue(0);
  }, [resetSignal, drag, flight]);

  const nudge = () => {
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const complete = () => {
    if (tornRef.current) return;
    tornRef.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    const finish = () => {
      setTorn(true);
      onConfirm();
    };
    if (reducedMotion) {
      flight.setValue(1);
      finish();
      return;
    }
    Animated.timing(flight, { toValue: 1, duration: 420, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(finish);
  };

  const tearByTap = () => {
    if (disabled || loading || tornRef.current) {
      if (disabled) nudge();
      return;
    }
    if (reducedMotion) {
      complete();
      return;
    }
    // Pops the holes one after the other, then lets the stub go.
    Animated.timing(drag, {
      toValue: TEAR_DISTANCE,
      duration: 520,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start(complete);
  };

  // PanResponder is created once: route the latest props through refs.
  const disabledRef = useRef(disabled || loading);
  disabledRef.current = disabled || loading;
  const completeRef = useRef(complete);
  completeRef.current = complete;
  const nudgeRef = useRef(nudge);
  nudgeRef.current = nudge;

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_e, g) => {
        if (tornRef.current || disabledRef.current) return;
        const value = Math.max(0, Math.min(TEAR_DISTANCE, g.dx));
        drag.setValue(value);
        const hole = Math.floor((value / TEAR_DISTANCE) * HOLES);
        if (hole !== lastHole.current && hole > lastHole.current) {
          lastHole.current = hole;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        }
      },
      onPanResponderRelease: (_e, g) => {
        if (tornRef.current) return;
        if (disabledRef.current) {
          nudgeRef.current();
          return;
        }
        if (g.dx >= TEAR_DISTANCE * 0.85) {
          drag.setValue(TEAR_DISTANCE);
          completeRef.current();
        } else {
          lastHole.current = -1;
          Animated.spring(drag, { toValue: 0, damping: 14, stiffness: 200, useNativeDriver: true }).start();
        }
      },
    }),
  ).current;

  const stubTranslateX = Animated.add(
    drag.interpolate({ inputRange: [0, TEAR_DISTANCE], outputRange: [0, 14] }),
    flight.interpolate({ inputRange: [0, 1], outputRange: [0, 220] }),
  );
  const stubTranslateY = flight.interpolate({ inputRange: [0, 1], outputRange: [0, 60] });
  const stubRotate = Animated.add(
    drag.interpolate({ inputRange: [0, TEAR_DISTANCE], outputRange: [0, 6] }),
    flight.interpolate({ inputRange: [0, 1], outputRange: [0, 28] }),
  ).interpolate({ inputRange: [0, 40], outputRange: ["0deg", "40deg"] });
  const stubOpacity = flight.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] });
  const shakeX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] });

  return (
    <Animated.View
      testID={testID}
      style={[styles.ticket, (disabled && !torn) && styles.disabled, { transform: [{ translateX: shakeX }] }]}>
      <Pressable
        onPress={tearByTap}
        disabled={torn}
        accessibilityRole="button"
        accessibilityLabel={torn ? confirmedLabel : label}
        accessibilityState={{ disabled: !!disabled || torn, busy: !!loading }}
        style={[styles.body, { backgroundColor: paper }]}>
        <View style={[styles.chip, { backgroundColor: tone === "danger" ? ON_DANGER_CHIP : tokens.surfaceSecondary }]}>
          {loading ? (
            <SwitchLoader
              color={tone === "danger" ? ON_DANGER : tokens.textPrimary}
              background={tone === "danger" ? paper : tokens.surfaceSecondary}
              size={18}
            />
          ) : (
            <Ionicons
              name={torn ? "checkmark" : icon}
              size={18}
              color={tone === "danger" ? ON_DANGER : tokens.textPrimary}
            />
          )}
        </View>
        <View style={styles.texts}>
          <Text style={[styles.label, { color: ink }]} numberOfLines={1}>
            {torn ? confirmedLabel : label}
          </Text>
          {(torn ? confirmedDescription : description) && (
            <Text style={[styles.description, { color: ink }]} numberOfLines={1}>
              {torn ? confirmedDescription : description}
            </Text>
          )}
        </View>
      </Pressable>

      {/* Perforation: each hole opens up as the drag passes it. */}
      <View style={[styles.perforation, { backgroundColor: paper }]} pointerEvents="none">
        {Array.from({ length: HOLES }).map((_, index) => {
          const start = (index / HOLES) * TEAR_DISTANCE;
          const scale = Animated.add(drag, flight.interpolate({ inputRange: [0, 1], outputRange: [0, TEAR_DISTANCE] })).interpolate({
            inputRange: [start, start + TEAR_DISTANCE / HOLES],
            outputRange: [1, 1.9],
            extrapolate: "clamp",
          });
          return (
            <Animated.View
              key={index}
              style={[styles.hole, { backgroundColor: tokens.groupedBackground, transform: [{ scaleY: scale }] }]}
            />
          );
        })}
      </View>

      <Animated.View
        {...pan.panHandlers}
        style={[
          styles.stub,
          {
            backgroundColor: paper,
            opacity: stubOpacity,
            transform: [{ translateX: stubTranslateX }, { translateY: stubTranslateY }, { rotate: stubRotate }],
          },
        ]}>
        <Pressable onPress={tearByTap} disabled={torn} style={styles.stubPress} accessibilityElementsHidden>
          <Ionicons name="cut-outline" size={16} color={ink} />
          <Text style={[styles.stubLabel, { color: ink }]} numberOfLines={1}>
            {stubLabel}
          </Text>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ticket: { flexDirection: "row", height: 64, width: "100%" },
  disabled: { opacity: 0.45 },
  body: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    borderTopLeftRadius: radius.lg,
    borderBottomLeftRadius: radius.lg,
  },
  chip: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 15, fontWeight: "700" },
  description: { fontSize: 12, opacity: 0.75 },
  perforation: { width: 8, justifyContent: "space-evenly", alignItems: "center", paddingVertical: 4 },
  hole: { width: 4, height: 4, borderRadius: radius.pill },
  stub: {
    width: STUB_WIDTH,
    borderTopRightRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  stubPress: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  stubLabel: { fontSize: 12, fontWeight: "700" },
});
