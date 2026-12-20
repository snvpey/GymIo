import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/Button";
import { SkeletonBlock } from "@/components/Skeleton";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { socialService } from "@/services/socialService";
import { muscleService } from "@/services/muscleService";
import { FeedCard } from "@/profile/social/FeedCard";

export const MY_SHARED_SESSIONS_PREVIEW = 3;

/**
 * Profil tab (GYM-218): the latest sessions the user shared, as their followers see them (same
 * cards and same rule as the Activités tab, GYM-210). « Tout voir » opens the public preview,
 * where the whole list is.
 */
export function MySharedSessionsSection({ username }: { username: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const sessionsQuery = useQuery({
    // Same key prefix as the Activités tab, so sharing or unsharing refreshes both.
    queryKey: ["profile-activities", username, "preview"],
    queryFn: () => socialService.getActivities(username, 0, MY_SHARED_SESSIONS_PREVIEW),
    enabled: !!username,
  });
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll, enabled: !!expandedId });
  const sessions = sessionsQuery.data?.content ?? [];

  return (
    <View testID="my-shared-sessions" style={styles.section}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: tokens.textSecondary }]}>{t("myProfile.sharedSessions")}</Text>
        {sessionsQuery.data && !sessionsQuery.data.last && (
          <Button
            testID="my-shared-sessions-all"
            compact
            variant="plain"
            label={t("myProfile.seeAll")}
            onPress={() => navigation.navigate("PublicProfile", { username })}
          />
        )}
      </View>
      {sessionsQuery.isLoading && <SkeletonBlock style={styles.skeleton} />}
      {sessionsQuery.isError && (
        <View style={[styles.card, { backgroundColor: tokens.surface }]}>
          <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("common.loadError")}</Text>
        </View>
      )}
      {sessionsQuery.isSuccess && sessions.length === 0 && (
        <View style={[styles.card, { backgroundColor: tokens.surface }]}>
          <Text testID="my-shared-sessions-empty" style={{ color: tokens.textSecondary, ...typography.callout }}>
            {t("myProfile.sharedSessionsEmpty")}
          </Text>
        </View>
      )}
      {sessions.map((item) => (
        <FeedCard
          key={item.sessionId}
          item={item}
          expanded={expandedId === item.sessionId}
          onToggleMuscles={() => setExpandedId((current) => (current === item.sessionId ? null : item.sessionId))}
          onOpenProfile={() => undefined}
          onOpenComments={() => navigation.navigate("SessionComments", { sessionId: item.sessionId })}
          muscles={musclesQuery.data}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 32 },
  title: { ...typography.footnote, textTransform: "uppercase" },
  card: { borderRadius: radius.lg, padding: spacing.md },
  skeleton: { height: 120, borderRadius: radius.lg },
});
