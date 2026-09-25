import React, { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { navigateToSession } from "@/navigation/navigationRef";

const SWIPE_DISMISS_THRESHOLD = 80;

function formatElapsedShort(totalSeconds: number): string {
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

/**
 * Figma "Workout In Progress Banner" (Workouts - List, node 69:24) - floats above whatever
 * screen/tab is currently showing so a session started earlier is never more than one tap away,
 * without forcing the user to stay on the session screen. Rendered once, at the RootNavigator
 * level, as a sibling of the tab navigator (see navigationRef.ts for why it can't just use
 * `useNavigation()`).
 */
export function WorkoutInProgressBanner() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { sessionId, workoutName, startedAt, dismissed, viewing, dismiss } = useActiveSessionStore();

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!sessionId) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [sessionId]);

  const translateX = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        translateX.setValue(gesture.dx);
        opacity.setValue(Math.max(0.2, 1 - Math.abs(gesture.dx) / 200));
      },
      onPanResponderRelease: (_, gesture) => {
        if (Math.abs(gesture.dx) > SWIPE_DISMISS_THRESHOLD) {
          Animated.timing(translateX, {
            toValue: gesture.dx > 0 ? 500 : -500,
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            dismiss();
            translateX.setValue(0);
            opacity.setValue(1);
          });
        } else {
          Animated.parallel([
            Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
          ]).start();
        }
      },
    }),
  ).current;

  if (!sessionId || dismissed || viewing) return null;

  const elapsedSeconds = startedAt ? Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000)) : 0;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[styles.wrapper, { top: insets.top + spacing.sm, transform: [{ translateX }], opacity }]}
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
});
