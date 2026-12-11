import React, { useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { BodyMapView, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { useBodyGestureLock } from "@/components/body3d/useBodyGestureLock";
import { useNetworkStatus } from "@/network/useNetworkStatus";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { muscleService } from "@/services/muscleService";
import { FEED_PAGE_SIZE, FeedItem, socialService } from "@/services/socialService";
import { feedStats } from "./publicProfileFormat";

/**
 * Activity feed (GYM-167): the sessions the accounts you follow chose to share, most recent first,
 * page by page. Offline, the pages already loaded stay on screen with a note. Only one card at a
 * time shows its 3D muscle model, to keep the list light.
 */
export function FeedScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { isOffline } = useNetworkStatus();
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const feedQuery = useInfiniteQuery({
    queryKey: ["social", "feed"],
    queryFn: ({ pageParam }) => socialService.getFeed(pageParam, FEED_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.last ? undefined : lastPage.number + 1),
  });
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll, enabled: !!expandedId });
  const items = feedQuery.data?.pages.flatMap((page) => page.content) ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader title={t("social.feedTitle")} onBack={() => navigation.goBack()} />
      {isOffline && <Text style={[styles.offline, { color: tokens.textSecondary }]}>{t("social.feedOffline")}</Text>}

      {feedQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {feedQuery.isError && items.length === 0 && (
        <InlineEmptyState
          icon="cloud-offline-outline"
          message={t("common.loadError")}
          actionLabel={t("common.retry")}
          onAction={() => feedQuery.refetch()}
        />
      )}
      {feedQuery.isSuccess && items.length === 0 && (
        <InlineEmptyState
          icon="people-outline"
          message={t("social.feedEmpty")}
          actionLabel={t("social.searchAction")}
          onAction={() => navigation.navigate("UserSearch" as never)}
        />
      )}

      <FlatList
        data={items}
        keyExtractor={(item) => item.sessionId}
        scrollEnabled={!bodyLocked}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (feedQuery.hasNextPage && !feedQuery.isFetchingNextPage && !isOffline) feedQuery.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl refreshing={feedQuery.isRefetching && !feedQuery.isFetchingNextPage} onRefresh={() => {
              feedQuery.refetch();
            }}
          />
        }
        ListFooterComponent={feedQuery.isFetchingNextPage ? <LoadingState message={t("common.loading")} /> : undefined}
        renderItem={({ item }) => (
          <FeedCard
            item={item}
            expanded={expandedId === item.sessionId}
            onToggleMuscles={() => setExpandedId((current) => (current === item.sessionId ? null : item.sessionId))}
            onOpenProfile={() => (navigation as any).navigate("PublicProfile", { username: item.username })}
            muscles={musclesQuery.data}
          />
        )}
      />
    </View>
  );
}

function FeedCard({
  item,
  expanded,
  onToggleMuscles,
  onOpenProfile,
  muscles,
}: {
  item: FeedItem;
  expanded: boolean;
  onToggleMuscles: () => void;
  onOpenProfile: () => void;
  muscles: React.ComponentProps<typeof WorkoutMuscleVisualization>["muscles"] | undefined;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [view, setView] = useState<BodyMapView>("front");
  const date = new Date(item.endedAt ?? item.startedAt).toLocaleDateString("fr-FR", {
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
            {t("social.feedRecords")} : {item.recordsBroken.join(", ")}
          </Text>
        </View>
      )}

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
  offline: { ...typography.caption, marginHorizontal: spacing.lg, marginBottom: spacing.sm },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  username: { ...typography.callout, fontWeight: "600" },
  date: { ...typography.footnote },
  workout: { ...typography.headline },
  stats: { flexDirection: "row", gap: spacing.xl },
  stat: { gap: 2 },
  statValue: { ...typography.headline, fontVariant: ["tabular-nums"] },
  statLabel: { ...typography.footnote },
  records: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  recordsText: { ...typography.caption, flex: 1 },
  musclesToggle: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44 },
  musclesToggleText: { ...typography.caption, fontWeight: "600" },
});
