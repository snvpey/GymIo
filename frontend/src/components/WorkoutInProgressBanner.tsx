import React, { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { navigateToSession } from "@/navigation/navigationRef";
import { useRestCountdown } from "@/sessions/RestTimerCard";
import { formatRest } from "@/sessions/useRestTimerStore";

const SWIPE_DISMISS_THRESHOLD = 80;
/** How far up the banner has to be dragged before it counts as a dismiss, same feel as the
 * existing horizontal swipe threshold. */
const SCROLL_UP_DISMISS_THRESHOLD = 80;

/** mm:ss, or h:mm:ss once a session runs past an hour - was minutes-only ("X min"/"HhMM"),
 * too coarse now that the banner is meant to double as the session's live timer. */
function formatElapsedShort(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function useElapsedSeconds(sessionId: string | null, startedAt: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!sessionId) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [sessionId]);
  return startedAt ? Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000)) : 0;
}

/**
 * Figma "Workout In Progress Banner" (Workouts - List, node 69:24) - floats above whatever
 * screen/tab is currently showing so a session started earlier is never more than one tap away,
 * without forcing the user to stay on the session screen. Rendered once, at the RootNavigator
 * level, as a sibling of the tab navigator (see navigationRef.ts for why it can't just use
 * `useNavigation()`).
 *
 * Dismissing it (swipe left/right, or scroll/drag up) doesn't stop the session, and now leaves a
 * small always-there time pill in the top-right corner (like iOS's own in-call status pill when
 * you leave the call screen) rather than losing the running timer entirely - tapping it returns
 * straight to the session, same as the full banner.
 */
export function WorkoutInProgressBanner() {
  const { sessionId, startedAt, dismissed, viewing } = useActiveSessionStore();
  const elapsedSeconds = useElapsedSeconds(sessionId, startedAt);

  if (!sessionId || viewing) return null;

  if (dismissed) {
    return <CompactTimePill sessionId={sessionId} elapsedSeconds={elapsedSeconds} />;
  }

  return <FullBanner sessionId={sessionId} elapsedSeconds={elapsedSeconds} />;
}

function FullBanner({ sessionId, elapsedSeconds }: { sessionId: string; elapsedSeconds: number }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { workoutName, dismiss } = useActiveSessionStore();
  // The rest timer keeps running outside SessionScreen (KAN-61) - surfaced here so it stays
  // visible from any tab.
  const restRemaining = useRestCountdown();

  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const dragAxis = useRef<"horizontal" | "vertical" | null>(null);

  const resetGesture = () => {
    dragAxis.current = null;
    translateX.setValue(0);
    translateY.setValue(0);
    opacity.setValue(1);
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => {
        const horizontalIntent = Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy);
        // Only upward drags count ("scroller vers le haut pour la faire partir") - a downward
        // drag falls through and does nothing, it isn't a dismiss gesture in that direction.
        const verticalIntent = gesture.dy < -8 && Math.abs(gesture.dy) > Math.abs(gesture.dx);
        return horizontalIntent || verticalIntent;
      },
      onPanResponderMove: (_, gesture) => {
        if (dragAxis.current === null) {
          dragAxis.current = Math.abs(gesture.dx) > Math.abs(gesture.dy) ? "horizontal" : "vertical";
        }
        if (dragAxis.current === "horizontal") {
          translateX.setValue(gesture.dx);
          opacity.setValue(Math.max(0.2, 1 - Math.abs(gesture.dx) / 200));
        } else {
          const dy = Math.min(0, gesture.dy);
          translateY.setValue(dy);
          opacity.setValue(Math.max(0.2, 1 - Math.abs(dy) / 200));
        }
      },
      onPanResponderRelease: (_, gesture) => {
        const dismissHorizontally = dragAxis.current === "horizontal" && Math.abs(gesture.dx) > SWIPE_DISMISS_THRESHOLD;
        const dismissUpward = dragAxis.current === "vertical" && -gesture.dy > SCROLL_UP_DISMISS_THRESHOLD;

        if (dismissHorizontally || dismissUpward) {
          const target = dismissHorizontally
            ? { translateX: gesture.dx > 0 ? 500 : -500, translateY: 0 }
            : { translateX: 0, translateY: -300 };
          Animated.parallel([
            Animated.timing(translateX, { toValue: target.translateX, duration: 180, useNativeDriver: true }),
            Animated.timing(translateY, { toValue: target.translateY, duration: 180, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
          ]).start(() => {
            dismiss();
            resetGesture();
          });
        } else {
          Animated.parallel([
            Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
            Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
          ]).start(() => {
            dragAxis.current = null;
          });
        }
      },
    }),
  ).current;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[styles.wrapper, { top: insets.top + spacing.sm, transform: [{ translateX }, { translateY }], opacity }]}
      pointerEvents="box-none">
      <Pressable
        onPress={() => navigateToSession(sessionId)}
        style={[styles.pill, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
        <View style={[styles.statusIcon, { backgroundColor: tokens.error }]}>
          <Ionicons name="stop-circle" size={20} color="#fff" />
        </View>

        <View style={styles.info}>
          <View style={styles.statusRow}>
            <View style={[styles.statusPill, { backgroundColor: tokens.error }]}>
              <Text style={styles.statusPillLabel}>{t("session.inProgress")}</Text>
            </View>
            <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{formatElapsedShort(elapsedSeconds)}</Text>
            {restRemaining > 0 && (
              <Text testID="banner-rest-remaining" style={{ color: tokens.accent, fontSize: 12, fontWeight: "600" }}>
                {t("session.restTimerBanner", { time: formatRest(restRemaining) })}
              </Text>
            )}
          </View>
          <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "600" }} numberOfLines={1}>
            {workoutName}
          </Text>
        </View>

        <Pressable
          onPress={() => navigateToSession(sessionId)}
          style={[styles.sessionButton, { backgroundColor: tokens.surfaceSecondary }]}>
          <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "500" }}>{t("session.bannerOpen")}</Text>
        </Pressable>
        <Pressable onPress={dismiss} hitSlop={8} style={styles.closeButton}>
          <Ionicons name="close" size={16} color={tokens.textSecondary} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

/**
 * What's left once the full banner has been dismissed (swiped away or scrolled up) - a small
 * always-visible time readout in the top-right corner, deliberately styled after iOS's own
 * green/blue in-call status pill (the one that shows when you leave the Phone/FaceTime screen
 * but a call is still going): same top-right placement, same "tap to go back" behavior. On this
 * branch it renders on every platform; restricting it to iOS specifically is a follow-up once
 * this propagates to the apple/apple-payment branches, per the Figma-call-pill request being
 * explicitly for "la branche apple".
 */
function CompactTimePill({ sessionId, elapsedSeconds }: { sessionId: string; elapsedSeconds: number }) {
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  }, [opacity]);

  return (
    <Animated.View
      style={[styles.compactWrapper, { top: insets.top + 6, opacity }]}
      pointerEvents="box-none">
      <Pressable onPress={() => navigateToSession(sessionId)} style={styles.compactPill}>
        <View style={styles.compactDot} />
        <Text style={styles.compactLabel}>{formatElapsedShort(elapsedSeconds)}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: "absolute", left: 12, right: 12, zIndex: 100, elevation: 100 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: spacing.sm,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  statusIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  info: { flex: 1, gap: 2 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  statusPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  statusPillLabel: { color: "#fff", fontSize: 11, fontWeight: "600" },
  sessionButton: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill },
  closeButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  compactWrapper: { position: "absolute", right: 12, zIndex: 100, elevation: 100 },
  compactPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  compactDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF3B30" },
  compactLabel: { color: "#000000", fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
});
