import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography, withAlpha } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { AchievementIcon } from "@/components/AchievementIcon";
import { sessionService } from "@/services/sessionService";
import { userService } from "@/services/userService";
import { Achievement, achievementService } from "@/services/achievementService";

/** Per account: the celebration is shown once, then never again on this device. */
export function firstSessionCelebrationKey(userId: string): string {
  return `gymio.firstSessionCelebrated.v1.${userId}`;
}

/** The first session's badge: the lowest unlocked tier of the session count, if the backend has it. */
export function firstSessionAchievement(achievements: Achievement[] | undefined): Achievement | null {
  const unlocked = (achievements ?? []).filter((a) => a.category === "WORKOUT_COUNT" && a.unlocked);
  return unlocked.sort((a, b) => a.tier - b.tier)[0] ?? null;
}

/**
 * GYM-241 (follow-up of GYM-226): under the user's own first session in the Home feed, a banner
 * « Bravo pour ta première séance ! » with the badge just unlocked and « Voir » (Mes données),
 * then « Bien joué ! Trouve des amis pour t'inspirer » toward the account search. Only while the
 * account has exactly one finished session, and only once per account: the flag is stored the
 * first time it shows, so it is gone on the next visit.
 */
export function FirstSessionCelebration() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const [state, setState] = useState<"unknown" | "show" | "hidden">("unknown");

  const sessionsCountQuery = useQuery({
    queryKey: ["profile", "lifetimeSessionsCount"],
    queryFn: sessionService.getLifetimeSessionsCount,
  });
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const achievementsQuery = useQuery({
    queryKey: ["achievements"],
    queryFn: achievementService.getAll,
    enabled: state === "show",
  });
  const userId = profileQuery.data?.id;
  const sessionsCount = sessionsCountQuery.data;

  useEffect(() => {
    if (state !== "unknown" || sessionsCount === undefined || !userId) return;
    if (sessionsCount !== 1) {
      setState("hidden");
      return;
    }
    const key = firstSessionCelebrationKey(userId);
    AsyncStorage.getItem(key)
      .then((value) => {
        if (value === "1") {
          setState("hidden");
          return;
        }
        setState("show");
        AsyncStorage.setItem(key, "1").catch(() => {});
      })
      .catch(() => setState("hidden"));
  }, [state, sessionsCount, userId]);

  if (state !== "show") return null;
  const achievement = firstSessionAchievement(achievementsQuery.data);

  return (
    <View testID="first-session-celebration" style={styles.container}>
      <View style={[styles.banner, { backgroundColor: withAlpha(tokens.positive, 0.14) }]}>
        {achievement ? (
          <AchievementIcon category={achievement.category} tier={achievement.tier} unlocked size={40} />
        ) : (
          <View style={[styles.iconTile, { backgroundColor: tokens.positive }]}>
            <Ionicons name="trophy" size={20} color={tokens.surface} />
          </View>
        )}
        <View style={styles.text}>
          <Text style={[styles.title, { color: tokens.textPrimary }]} accessibilityRole="header">
            {t("home.firstSessionTitle")}
          </Text>
          <Text style={[styles.body, { color: tokens.textSecondary }]}>
            {achievement ? t("home.firstSessionAchievement") : t("home.firstSessionBody")}
          </Text>
        </View>
        <Button
          testID="first-session-see"
          compact
          variant="secondary"
          label={t("home.firstSessionSee")}
          onPress={() => navigation.navigate("Performance", { tab: "myData" })}
        />
      </View>
      <View style={[styles.invite, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
        <Text style={[styles.body, { color: tokens.textPrimary, flex: 1 }]}>{t("home.firstSessionFriends")}</Text>
        <Button
          testID="first-session-friends"
          compact
          label={t("home.firstSessionFriendsAction")}
          onPress={() => navigation.navigate("Profile", { screen: "UserSearch", params: {}, initial: false })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  banner: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, padding: spacing.md },
  iconTile: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: 2 },
  title: { ...typography.headline },
  body: { ...typography.callout },
  invite: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
  },
});
