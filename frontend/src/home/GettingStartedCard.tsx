import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { AnimatedFill } from "@/components/motion/AnimatedFill";
import { achievementService } from "@/services/achievementService";
import { sessionService } from "@/services/sessionService";
import { socialService } from "@/services/socialService";
import { userService } from "@/services/userService";
import { SESSION_GOALS_KEY } from "@/performance/progress/ProgressView";
import { FOLLOW_TARGET, START_STEPS, STARTER_ACHIEVEMENT_BY_STEP, StartStepKey, startChecklist } from "./startChecklist";

// Once every step is done (or the card is hidden), it never comes back: it is a first-launch
// helper, not a permanent widget. Same key as the GYM-149 card, so a card already hidden stays so.
const STORAGE_KEY = "gymio.gettingStarted.closed.v1";
// GYM-240: steps skipped with « Je préfère pas » (only the weight, which stays private anyway).
const SKIPPED_KEY = "gymio.gettingStarted.skipped.v1";

const STEP_LABEL_KEYS: Record<StartStepKey, string> = {
  session: "home.startStepSession",
  follow: "home.startStepFollowCount",
  photo: "home.startStepPhoto",
  goal: "home.startStepGoal",
  post: "home.startStepPost",
  weight: "home.startStepWeightPrivate",
};

const STEP_HINT_KEYS: Record<StartStepKey, string> = {
  session: "home.startHintSession",
  follow: "home.startHintFollow",
  photo: "home.startHintPhoto",
  goal: "home.startHintGoal",
  post: "home.startHintPost",
  weight: "home.startHintWeight",
};

const STEP_ICONS: Record<StartStepKey, keyof typeof Ionicons.glyphMap> = {
  session: "barbell",
  follow: "people",
  photo: "camera",
  goal: "flag",
  post: "create",
  weight: "scale",
};

function parseSkipped(value: string | null): StartStepKey[] {
  try {
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed.filter((key): key is StartStepKey => START_STEPS.includes(key)) : [];
  } catch {
    return [];
  }
}

/**
 * GYM-240 (redesign of the GYM-204 card): « Garde le rythme ! ». A progress bar in segments (one
 * per step, done ones in positive), then one row per step: a round dot (green check once done,
 * the row then greyed), a colored icon from the categorical palette, a title (with its counter for
 * the follows), a hint and a chevron. The weight step carries its two buttons in the row: add it,
 * or skip it. A cross hides the card; it also goes away once every step is done.
 *
 * GYM-243: the card is now the « Défi de démarrage » (no second card): a « post » step is added,
 * every step but the weight unlocks a starter achievement (« Succès débloqué » once done), and
 * « Commencer le défi » opens Workouts.
 */
export function GettingStartedCard() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const [closed, setClosed] = useState<boolean | null>(null);
  const [skipped, setSkipped] = useState<StartStepKey[] | null>(null);

  const sessionsCountQuery = useQuery({
    queryKey: ["profile", "lifetimeSessionsCount"],
    queryFn: sessionService.getLifetimeSessionsCount,
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const statsQuery = useQuery({ queryKey: ["social", "stats"], queryFn: socialService.getFollowStats });
  const goalsQuery = useQuery({ queryKey: SESSION_GOALS_KEY, queryFn: userService.getSessionGoals });
  // GYM-243: the posts count comes with the starter achievement « premier post ».
  const achievementsQuery = useQuery({ queryKey: ["achievements"], queryFn: achievementService.getAll });

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => setClosed(value === "1"))
      .catch(() => setClosed(false));
    AsyncStorage.getItem(SKIPPED_KEY)
      .then((value) => setSkipped(parseSkipped(value)))
      .catch(() => setSkipped([]));
  }, []);

  const following = statsQuery.data?.following;
  const checklist = startChecklist({
    sessionsCount: sessionsCountQuery.data,
    following,
    avatarUrl: profileQuery.data ? profileQuery.data.avatarUrl ?? null : undefined,
    weeklyGoal: goalsQuery.data ? goalsQuery.data.sessionsPerWeek : undefined,
    latestWeightKg: profileQuery.data ? profileQuery.data.latestWeightKg ?? null : undefined,
    postsCount: achievementsQuery.data
      ? achievementsQuery.data.find((a) => a.code === STARTER_ACHIEVEMENT_BY_STEP.post)?.currentValue ?? 0
      : undefined,
    skipped: skipped ?? [],
  });
  const ready = checklist.loaded && skipped !== null;

  const close = () => {
    setClosed(true);
    AsyncStorage.setItem(STORAGE_KEY, "1").catch(() => {});
  };

  const skip = (step: StartStepKey) => {
    const next = Array.from(new Set([...(skipped ?? []), step]));
    setSkipped(next);
    AsyncStorage.setItem(SKIPPED_KEY, JSON.stringify(next)).catch(() => {});
  };

  useEffect(() => {
    if (ready && checklist.allDone && closed === false) close();
  }, [ready, checklist.allDone, closed]);

  if (closed !== false || !ready || checklist.allDone) return null;

  const open = (step: StartStepKey) => {
    switch (step) {
      case "session":
        return navigation.navigate("Workouts");
      case "follow":
        return navigation.navigate("Profile", { screen: "UserSearch", params: {}, initial: false });
      case "photo":
        return navigation.navigate("Profile", { screen: "MyProfile" });
      case "goal":
        return navigation.navigate("Performance");
      case "post":
        return navigation.navigate("Profile", { screen: "PostComposer", initial: false });
      default:
        return navigation.navigate("Settings", { screen: "ProfileHome", params: { initialTab: "measurements" } });
    }
  };
  const total = START_STEPS.length;

  return (
    <View testID="getting-started-card" style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: tokens.textPrimary }]} accessibilityRole="header">
          {t("home.startTitle")}
        </Text>
        <Pressable
          testID="getting-started-hide"
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t("home.startHide")}
          hitSlop={8}
          style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
          <Ionicons name="close" size={20} color={tokens.textSecondary} />
        </Pressable>
      </View>
      <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>{t("home.startSubtitle")}</Text>

      <View style={styles.progressRow}>
        <View
          testID="getting-started-segments"
          style={styles.segments}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: total, now: checklist.doneCount }}>
          {START_STEPS.map((step) => (
            <View key={step} testID={`getting-started-segment-${step}`} style={[styles.segment, { backgroundColor: tokens.surfaceSecondary }]}>
              {/* GYM-236: a done segment fills up instead of switching color at once. */}
              <AnimatedFill testID={`getting-started-segment-fill-${step}`} ratio={checklist.done[step] ? 1 : 0} color={tokens.positive} />
            </View>
          ))}
        </View>
        <Text testID="getting-started-progress" style={[styles.progressText, { color: tokens.textSecondary }]}>
          {t("home.startProgress", { done: checklist.doneCount, total })}
        </Text>
      </View>

      <View style={styles.steps}>
        {START_STEPS.map((step, index) => {
          const isDone = checklist.done[step];
          const iconColor = tokens.categorical[index % tokens.categorical.length];
          const hasInlineActions = step === "weight" && !isDone;
          const label = t(STEP_LABEL_KEYS[step], { count: Math.min(following ?? 0, FOLLOW_TARGET), total: FOLLOW_TARGET });
          return (
            <View key={step} style={[styles.stepBlock, isDone && styles.stepDone]}>
              <Pressable
                testID={`getting-started-${step}`}
                onPress={() => open(step)}
                disabled={isDone}
                accessibilityRole="button"
                accessibilityState={{ checked: isDone, disabled: isDone }}
                style={({ pressed }) => [styles.stepRow, pressed && styles.pressed]}>
                <View
                  style={[
                    styles.stepDot,
                    isDone ? { backgroundColor: tokens.positive, borderColor: tokens.positive } : { borderColor: tokens.separator },
                  ]}>
                  {isDone && <Ionicons name="checkmark" size={13} color={tokens.surface} />}
                </View>
                <View style={[styles.iconTile, { backgroundColor: iconColor }]}>
                  <Ionicons name={STEP_ICONS[step]} size={16} color={tokens.surface} />
                </View>
                <View style={styles.stepText}>
                  <Text style={[styles.stepLabel, { color: isDone ? tokens.textSecondary : tokens.textPrimary }]} numberOfLines={2}>
                    {label}
                  </Text>
                  <Text style={[styles.stepHint, { color: tokens.textSecondary }]} numberOfLines={2}>
                    {isDone && STARTER_ACHIEVEMENT_BY_STEP[step] ? t("home.startUnlocked") : t(STEP_HINT_KEYS[step])}
                  </Text>
                </View>
                {!isDone && !hasInlineActions && <Ionicons name="chevron-forward" size={16} color={tokens.textTertiary} />}
              </Pressable>
              {hasInlineActions && (
                <View style={styles.inlineActions}>
                  <Button testID="getting-started-weight-add" compact label={t("home.startAddWeight")} onPress={() => open("weight")} style={styles.inlineButton} />
                  <Button
                    testID="getting-started-weight-skip"
                    compact
                    variant="secondary"
                    label={t("home.startSkip")}
                    onPress={() => skip("weight")}
                    style={styles.inlineButton}
                  />
                </View>
              )}
            </View>
          );
        })}
      </View>

      <Button
        testID="getting-started-start"
        label={t("home.startChallenge")}
        icon="flag"
        onPress={() => navigation.navigate("Workouts")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.sm, marginBottom: spacing.md },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { ...typography.headline, flex: 1 },
  subtitle: { ...typography.caption },
  closeButton: { minWidth: 44, minHeight: 44, alignItems: "flex-end", justifyContent: "center" },
  progressRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  segments: { flex: 1, flexDirection: "row", gap: 4 },
  segment: { flex: 1, height: 6, borderRadius: radius.pill, overflow: "hidden" },
  progressText: { ...typography.caption, fontVariant: ["tabular-nums"] },
  steps: { gap: 2 },
  stepBlock: { gap: spacing.xs },
  stepDone: { opacity: 0.6 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 52, paddingVertical: spacing.xs },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  iconTile: { width: 30, height: 30, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  stepText: { flex: 1, gap: 2 },
  stepLabel: { ...typography.callout, fontWeight: "600" },
  stepHint: { ...typography.caption },
  inlineActions: { flexDirection: "row", gap: spacing.sm, paddingLeft: 22 + 30 + spacing.sm * 2, paddingBottom: spacing.xs },
  inlineButton: { flex: 1 },
  pressed: { opacity: 0.6 },
});
