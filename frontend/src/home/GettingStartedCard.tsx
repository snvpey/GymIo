import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { sessionService } from "@/services/sessionService";
import { socialService } from "@/services/socialService";
import { userService } from "@/services/userService";
import { SESSION_GOALS_KEY } from "@/performance/progress/ProgressView";
import { START_STEPS, StartStepKey, startChecklist } from "./startChecklist";

// Once every step is done (or the card is hidden), it never comes back: it is a first-launch
// helper, not a permanent widget. Same key as the GYM-149 card, so a card already hidden stays so.
const STORAGE_KEY = "gymio.gettingStarted.closed.v1";

const STEP_LABEL_KEYS: Record<StartStepKey, string> = {
  session: "home.startStepSession",
  follow: "home.startStepFollow",
  photo: "home.startStepPhoto",
  goal: "home.startStepGoal",
  weight: "home.startStepWeightPrivate",
};

/**
 * GYM-204 (replaces the GYM-149 card): « Pour bien démarrer », a checklist with a progress bar in
 * the spirit of Strava's welcome card. Five steps (first session, follow 3 people, profile photo,
 * goal of the week, weight, which stays private); each one opens the screen that sets it. The card
 * goes away when everything is done or when it is hidden.
 */
export function GettingStartedCard() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const [closed, setClosed] = useState<boolean | null>(null);

  const sessionsCountQuery = useQuery({
    queryKey: ["profile", "lifetimeSessionsCount"],
    queryFn: sessionService.getLifetimeSessionsCount,
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const statsQuery = useQuery({ queryKey: ["social", "stats"], queryFn: socialService.getFollowStats });
  const goalsQuery = useQuery({ queryKey: SESSION_GOALS_KEY, queryFn: userService.getSessionGoals });

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => setClosed(value === "1"))
      .catch(() => setClosed(false));
  }, []);

  const checklist = startChecklist({
    sessionsCount: sessionsCountQuery.data,
    following: statsQuery.data?.following,
    avatarUrl: profileQuery.data ? profileQuery.data.avatarUrl ?? null : undefined,
    weeklyGoal: goalsQuery.data ? goalsQuery.data.sessionsPerWeek : undefined,
    latestWeightKg: profileQuery.data ? profileQuery.data.latestWeightKg ?? null : undefined,
  });

  const close = () => {
    setClosed(true);
    AsyncStorage.setItem(STORAGE_KEY, "1").catch(() => {});
  };

  useEffect(() => {
    if (checklist.loaded && checklist.allDone && closed === false) close();
  }, [checklist.loaded, checklist.allDone, closed]);

  if (closed !== false || !checklist.loaded || checklist.allDone) return null;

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
      default:
        return navigation.navigate("Settings", { screen: "ProfileHome", params: { initialTab: "measurements" } });
    }
  };
  const total = START_STEPS.length;

  return (
    <View testID="getting-started-card" style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
      <View style={styles.headerRow}>
        <Text style={{ color: tokens.textPrimary, ...typography.headline }} accessibilityRole="header">
          {t("home.startTitle")}
        </Text>
        <Text testID="getting-started-progress" style={{ color: tokens.textSecondary, ...typography.caption, fontVariant: ["tabular-nums"] }}>
          {t("home.startProgress", { done: checklist.doneCount, total })}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: tokens.accentSubtle }]}>
        <View style={[styles.fill, { backgroundColor: tokens.accent, width: `${Math.round((checklist.doneCount / total) * 100)}%` }]} />
      </View>

      <View style={styles.steps}>
        {START_STEPS.map((step) => {
          const isDone = checklist.done[step];
          return (
            <Pressable
              key={step}
              testID={`getting-started-${step}`}
              onPress={() => open(step)}
              disabled={isDone}
              accessibilityRole="button"
              accessibilityState={{ checked: isDone, disabled: isDone }}
              style={({ pressed }) => [styles.stepRow, pressed && styles.pressed]}>
              <View
                style={[
                  styles.stepDot,
                  isDone ? { backgroundColor: tokens.accent, borderColor: tokens.accent } : { borderColor: tokens.separator },
                ]}>
                {isDone && <Ionicons name="checkmark" size={13} color={tokens.onAccent} />}
              </View>
              <Text
                style={[styles.stepLabel, { color: isDone ? tokens.textSecondary : tokens.textPrimary }, isDone && styles.stepLabelDone]}>
                {t(STEP_LABEL_KEYS[step])}
              </Text>
              {!isDone && <Ionicons name="chevron-forward" size={16} color={tokens.textTertiary} />}
            </Pressable>
          );
        })}
      </View>

      <Pressable testID="getting-started-hide" onPress={close} accessibilityRole="button" style={styles.hide}>
        <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("home.startHide")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.sm, marginBottom: spacing.md },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  track: { height: 6, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill },
  steps: { gap: 2 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  stepLabel: { flex: 1, ...typography.callout },
  stepLabelDone: { textDecorationLine: "line-through" },
  hide: { alignSelf: "flex-end", minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs },
  pressed: { opacity: 0.6 },
});
