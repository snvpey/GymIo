import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { IntelligenceGlow } from "@/components/motion/IntelligenceGlow";
import { workoutService } from "@/services/workoutService";
import { sessionService } from "@/services/sessionService";
import { userService } from "@/services/userService";

// Once the three steps are done (or the card is hidden), it never comes back, even if the user
// later deletes every workout: it is a first-launch helper, not a permanent widget.
const STORAGE_KEY = "gymio.gettingStarted.closed.v1";

type StepKey = "workout" | "session" | "weight";

/**
 * GYM-149, first launch: instead of a Home made of empty cards, one card that says where to
 * start. Three steps with a progress bar (choose a workout, do the first session, add your
 * weight); the first step that is not done is open with its actions, the others are one line.
 * The workout step offers the three ways in: a ready-made program (Workouts > Exemples), a
 * workout of your own, or the AI generator.
 */
export function GettingStartedCard() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const [closed, setClosed] = useState<boolean | null>(null);

  const workoutsQuery = useQuery({ queryKey: ["workouts"], queryFn: workoutService.list });
  const sessionsCountQuery = useQuery({
    queryKey: ["profile", "lifetimeSessionsCount"],
    queryFn: sessionService.getLifetimeSessionsCount,
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => setClosed(value === "1"))
      .catch(() => setClosed(false));
  }, []);

  const loaded = workoutsQuery.data != null && sessionsCountQuery.data != null && profileQuery.data != null;
  const done: Record<StepKey, boolean> = {
    workout: (workoutsQuery.data?.content.length ?? 0) > 0 || (sessionsCountQuery.data ?? 0) > 0,
    session: (sessionsCountQuery.data ?? 0) > 0,
    weight: profileQuery.data?.latestWeightKg != null,
  };
  const doneCount = Object.values(done).filter(Boolean).length;
  const allDone = doneCount === 3;

  const close = () => {
    setClosed(true);
    AsyncStorage.setItem(STORAGE_KEY, "1").catch(() => {});
  };

  useEffect(() => {
    if (loaded && allDone && closed === false) close();
  }, [loaded, allDone, closed]);

  if (closed !== false || !loaded || allDone) return null;

  const openWorkouts = (intent?: "examples" | "create" | "builder") => navigation.navigate("Workouts", intent ? { intent } : undefined);
  const currentStep: StepKey = !done.workout ? "workout" : !done.session ? "session" : "weight";

  const steps: { key: StepKey; label: string }[] = [
    { key: "workout", label: t("home.startStepWorkout") },
    { key: "session", label: t("home.startStepSession") },
    { key: "weight", label: t("home.startStepWeight") },
  ];

  return (
    <View testID="getting-started-card" style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
      <View style={styles.headerRow}>
        <Text style={{ color: tokens.textPrimary, ...typography.headline }} accessibilityRole="header">
          {t("home.startTitle")}
        </Text>
        <Text style={{ color: tokens.textSecondary, ...typography.caption, fontVariant: ["tabular-nums"] }}>
          {t("home.startProgress", { done: doneCount, total: 3 })}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: tokens.accentSubtle }]}>
        <View style={[styles.fill, { backgroundColor: tokens.accent, width: `${Math.round((doneCount / 3) * 100)}%` }]} />
      </View>

      <View style={styles.steps}>
        {steps.map((step) => {
          const isDone = done[step.key];
          const isCurrent = step.key === currentStep;
          return (
            <View key={step.key} style={styles.step}>
              <View style={styles.stepRow}>
                <View
                  style={[
                    styles.stepDot,
                    isDone
                      ? { backgroundColor: tokens.accent, borderColor: tokens.accent }
                      : { borderColor: isCurrent ? tokens.textPrimary : tokens.separator },
                  ]}>
                  {isDone && <Ionicons name="checkmark" size={13} color={tokens.onAccent} />}
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    { color: isDone ? tokens.textSecondary : tokens.textPrimary },
                    isDone && styles.stepLabelDone,
                    isCurrent && { fontWeight: "600" },
                  ]}>
                  {step.label}
                </Text>
              </View>

              {isCurrent && step.key === "workout" && (
                <View style={styles.actions}>
                  <Pressable
                    testID="getting-started-examples"
                    onPress={() => openWorkouts("examples")}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.primary, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
                    <Ionicons name="albums-outline" size={18} color={tokens.onAccent} />
                    <Text style={{ color: tokens.onAccent, ...typography.callout, fontWeight: "600" }}>{t("home.startPickProgram")}</Text>
                  </Pressable>
                  <View style={styles.secondaryRow}>
                    <Pressable
                      onPress={() => openWorkouts("create")}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.secondary, { backgroundColor: tokens.surfaceSecondary }, pressed && styles.pressed]}>
                      <Ionicons name="create-outline" size={18} color={tokens.textPrimary} />
                      <Text style={[styles.secondaryLabel, { color: tokens.textPrimary }]} numberOfLines={2}>
                        {t("home.startCreateOwn")}
                      </Text>
                    </Pressable>
                    <IntelligenceGlow borderRadius={radius.md} thickness={1.5} innerBackground={tokens.surface} style={styles.grow} fill>
                      <Pressable
                        testID="getting-started-generate"
                        onPress={() => openWorkouts("builder")}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
                        <Ionicons name="sparkles" size={18} color={tokens.textPrimary} />
                        <Text style={[styles.secondaryLabel, { color: tokens.textPrimary }]} numberOfLines={2}>
                          {t("home.startGenerate")}
                        </Text>
                      </Pressable>
                    </IntelligenceGlow>
                  </View>
                </View>
              )}

              {isCurrent && step.key === "session" && (
                <Pressable
                  onPress={() => openWorkouts()}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.primary, styles.stepAction, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
                  <Ionicons name="play" size={16} color={tokens.onAccent} />
                  <Text style={{ color: tokens.onAccent, ...typography.callout, fontWeight: "600" }}>{t("home.startFirstSession")}</Text>
                </Pressable>
              )}

              {isCurrent && step.key === "weight" && (
                <Pressable
                  onPress={() => navigation.navigate("Settings", { screen: "ProfileHome", params: { initialTab: "measurements" } })}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.primary, styles.stepAction, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
                  <Ionicons name="scale-outline" size={16} color={tokens.onAccent} />
                  <Text style={{ color: tokens.onAccent, ...typography.callout, fontWeight: "600" }}>{t("home.startAddWeight")}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>

      <Pressable onPress={close} hitSlop={8} accessibilityRole="button" style={styles.hide}>
        <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("home.startHide")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.sm, gap: spacing.md },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  track: { height: 6, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: 6, borderRadius: radius.pill },
  steps: { gap: spacing.md },
  step: { gap: spacing.sm },
  stepRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  stepDot: { width: 22, height: 22, borderRadius: radius.pill, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  stepLabel: { ...typography.callout, flex: 1 },
  stepLabelDone: { textDecorationLine: "line-through" },
  actions: { gap: spacing.sm, marginLeft: 22 + spacing.md },
  stepAction: { marginLeft: 22 + spacing.md },
  primary: { flexDirection: "row", gap: spacing.sm, minHeight: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  secondaryRow: { flexDirection: "row", gap: spacing.sm },
  // GYM-193: icon above a centred label, so a label on two lines (long languages, small iPhones)
  // stays centred and the icon is never pushed out of the button.
  secondary: { flex: 1, gap: spacing.xs, minHeight: 64, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  secondaryLabel: { ...typography.caption, fontWeight: "600", textAlign: "center" },
  grow: { flex: 1 },
  hide: { alignSelf: "center", minHeight: 32, justifyContent: "center" },
  pressed: { opacity: 0.7 },
});
