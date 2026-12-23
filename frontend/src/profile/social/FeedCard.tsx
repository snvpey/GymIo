import React, { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { formatDate } from "@/utils/format";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { BodyMapView, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { useTheme } from "@/theme/ThemeProvider";
import { KudosIcon } from "@/profile/social/KudosIcon";
import { lightImpact } from "@/components/motion/haptics";
import { radius, spacing, typography } from "@/theme/tokens";
import { FeedItem, socialService } from "@/services/socialService";
import { showAlert } from "@/utils/alert";
import { feedRecordNames, feedStats } from "./publicProfileFormat";

/**
 * A shared session (GYM-167, GYM-168): author, workout, figures without health data, records,
 * kudos, comments and the muscles worked on demand. Used by the home feed (GYM-201) and the
 * Activités tab of a profile (GYM-210).
 */
export function FeedCard({
  item,
  expanded,
  onToggleMuscles,
  onOpenProfile,
  onOpenComments,
  muscles,
}: {
  item: FeedItem;
  expanded: boolean;
  onToggleMuscles: () => void;
  onOpenProfile: () => void;
  onOpenComments: () => void;
  muscles: React.ComponentProps<typeof WorkoutMuscleVisualization>["muscles"] | undefined;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [view, setView] = useState<BodyMapView>("front");
  // GYM-168: the kudos switch answers at once; the server's count replaces the guess.
  const [kudos, setKudos] = useState({ kudosCount: item.kudosCount, viewerGaveKudos: item.viewerGaveKudos });
  const kudosMutation = useMutation({
    mutationFn: (give: boolean) => (give ? socialService.giveKudos(item.sessionId) : socialService.removeKudos(item.sessionId)),
    onSuccess: setKudos,
    onError: () => {
      setKudos({ kudosCount: item.kudosCount, viewerGaveKudos: item.viewerGaveKudos });
      showAlert(t("social.followError"));
    },
  });
  const toggleKudos = () => {
    const give = !kudos.viewerGaveKudos;
    // GYM-238: a light tap when the Bravo is given.
    if (give) lightImpact();
    setKudos((current) => ({ kudosCount: Math.max(0, current.kudosCount + (give ? 1 : -1)), viewerGaveKudos: give }));
    kudosMutation.mutate(give);
  };
  const date = formatDate(item.endedAt ?? item.startedAt, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <View testID={`feed-item-${item.sessionId}`} style={[styles.card, { backgroundColor: tokens.surface }]}>
      <Pressable onPress={onOpenProfile} accessibilityRole="button" style={styles.header}>
        <UserAvatar
          avatarUrl={item.avatarUrl}
          displayName={item.username}
          size={36}
          backgroundColor={tokens.surfaceSecondary}
          textColor={tokens.textPrimary}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.username, { color: tokens.textPrimary }]} numberOfLines={1}>
            {item.username}
          </Text>
          <Text style={[styles.date, { color: tokens.textSecondary }]}>{date}</Text>
        </View>
      </Pressable>

      <Text style={[styles.workout, { color: tokens.textPrimary }]}>{item.workoutName}</Text>

      {/* GYM-208: the photo taken at the end of the session (the feed only lists shared sessions). */}
      {item.photoUrl ? (
        <Image
          testID={`feed-item-photo-${item.sessionId}`}
          source={{ uri: item.photoUrl }}
          style={[styles.photo, { backgroundColor: tokens.surfaceSecondary }]}
          resizeMode="cover"
          accessibilityLabel={t("session.photo.previewLabel")}
        />
      ) : null}

      <View style={styles.stats}>
        {feedStats(item).map((stat) => (
          <View key={stat.key} style={styles.stat}>
            <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{stat.value}</Text>
            <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>{t(stat.labelKey)}</Text>
          </View>
        ))}
      </View>

      {item.recordsBroken.length > 0 && (
        <View style={styles.records}>
          <Ionicons name="trophy-outline" size={16} color={tokens.textPrimary} />
          <Text style={[styles.recordsText, { color: tokens.textPrimary }]}>
            {t("social.feedRecords")} : {feedRecordNames(item).join(", ")}
          </Text>
        </View>
      )}

      <View style={styles.reactions}>
        {!item.mine && (
          <Pressable
            testID={`feed-item-${item.sessionId}-kudos`}
            onPress={toggleKudos}
            disabled={kudosMutation.isPending}
            accessibilityRole="button"
            accessibilityState={{ selected: kudos.viewerGaveKudos }}
            accessibilityLabel={kudos.viewerGaveKudos ? t("social.kudosGiven") : t("social.kudos")}
            style={styles.reaction}>
            <KudosIcon given={kudos.viewerGaveKudos} />
            <Text style={[styles.reactionText, { color: tokens.textPrimary }]}>
              {kudos.kudosCount > 0 ? `${t("social.kudos")} · ${kudos.kudosCount}` : t("social.kudos")}
            </Text>
          </Pressable>
        )}
        {item.mine && kudos.kudosCount > 0 && (
          <View style={styles.reaction}>
            <Ionicons name="flame" size={20} color={tokens.textPrimary} />
            <Text style={[styles.reactionText, { color: tokens.textPrimary }]}>{`${t("social.kudos")} · ${kudos.kudosCount}`}</Text>
          </View>
        )}
        <Pressable
          testID={`feed-item-${item.sessionId}-comments`}
          onPress={onOpenComments}
          accessibilityRole="button"
          style={styles.reaction}>
          <Ionicons name="chatbubble-outline" size={18} color={tokens.textPrimary} />
          <Text style={[styles.reactionText, { color: tokens.textPrimary }]}>
            {item.commentsCount > 0 ? `${t("social.commentsTitle")} · ${item.commentsCount}` : t("social.commentsAction")}
          </Text>
        </Pressable>
      </View>

      {item.muscleCodes.length > 0 && (
        <>
          <Pressable
            testID={`feed-item-${item.sessionId}-muscles`}
            onPress={onToggleMuscles}
            accessibilityRole="button"
            style={styles.musclesToggle}>
            <Ionicons name="body-outline" size={16} color={tokens.textSecondary} />
            <Text style={[styles.musclesToggleText, { color: tokens.textSecondary }]}>
              {expanded ? t("social.feedHideMuscles") : t("social.feedShowMuscles")}
            </Text>
          </Pressable>
          {expanded && muscles && (
            <WorkoutMuscleVisualization
              muscles={muscles}
              targetedMuscleCodes={item.muscleCodes}
              view={view}
              onViewChange={setView}
              height={240}
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  username: { ...typography.callout, fontWeight: "600" },
  date: { ...typography.footnote },
  workout: { ...typography.headline },
  photo: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.md },
  stats: { flexDirection: "row", gap: spacing.xl },
  stat: { gap: 2 },
  statValue: { ...typography.headline, fontVariant: ["tabular-nums"] },
  statLabel: { ...typography.footnote },
  records: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  recordsText: { ...typography.caption, flex: 1 },
  reactions: { flexDirection: "row", gap: spacing.lg },
  reaction: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44 },
  reactionText: { ...typography.caption, fontWeight: "600" },
  musclesToggle: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44 },
  musclesToggleText: { ...typography.caption, fontWeight: "600" },
});
