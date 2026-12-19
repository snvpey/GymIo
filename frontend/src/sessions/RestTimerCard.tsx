import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { formatRest, remainingRestSeconds, REST_EXTEND_STEP_SECONDS, useRestTimerStore } from "@/sessions/useRestTimerStore";

/** Seconds left on the running rest timer (0 when none), re-rendered every half second. */
export function useRestCountdown(): number {
  const endsAt = useRestTimerStore((s) => s.endsAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt == null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [endsAt]);
  return remainingRestSeconds(endsAt, now);
}

/**
 * Non-blocking rest countdown shown above the session's action bar (KAN-61). Nothing modal:
 * series stay editable and navigation stays free while it runs.
 */
export function RestTimerCard() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const remaining = useRestCountdown();
  const durationSeconds = useRestTimerStore((s) => s.durationSeconds);
  const exerciseName = useRestTimerStore((s) => s.exerciseName);
  const extend = useRestTimerStore((s) => s.extend);
  const skip = useRestTimerStore((s) => s.skip);

  if (remaining <= 0) return null;

  const ratio = durationSeconds > 0 ? Math.min(1, remaining / durationSeconds) : 0;

  return (
    <View testID="rest-timer-card" style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
      <View style={styles.row}>
        <Ionicons name="timer-outline" size={20} color={tokens.accent} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: tokens.textSecondary, fontSize: 12 }} numberOfLines={1}>
            {exerciseName ? t("session.restTimerAfter", { exercise: exerciseName }) : t("session.restTimerTitle")}
          </Text>
          <Text testID="rest-timer-remaining" style={{ color: tokens.textPrimary, ...typography.headline }}>
            {formatRest(remaining)}
          </Text>
        </View>
        <Pressable
          testID="rest-timer-extend"
          onPress={() => extend()}
          hitSlop={8}
          style={({ pressed }) => [styles.button, { backgroundColor: tokens.surfaceSecondary }, pressed && styles.pressed]}>
          <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "500" }}>
            {t("session.restTimerExtend", { seconds: REST_EXTEND_STEP_SECONDS })}
          </Text>
        </Pressable>
        <Pressable
          testID="rest-timer-skip"
          onPress={skip}
          hitSlop={8}
          style={({ pressed }) => [styles.button, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
          <Text style={{ color: tokens.onAccent, fontSize: 13, fontWeight: "500" }}>{t("session.restTimerSkip")}</Text>
        </Pressable>
      </View>
      <View style={[styles.track, { backgroundColor: tokens.surfaceSecondary }]}>
        <View style={[styles.value, { backgroundColor: tokens.accent, width: `${Math.round(ratio * 100)}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.sm,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  button: { height: 34, paddingHorizontal: spacing.md, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7 },
  track: { height: 4, borderRadius: radius.pill, overflow: "hidden" },
  value: { height: 4, borderRadius: radius.pill },
});
