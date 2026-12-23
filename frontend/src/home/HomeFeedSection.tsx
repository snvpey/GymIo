import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { useNetworkStatus } from "@/network/useNetworkStatus";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { muscleService } from "@/services/muscleService";
import { FEED_PAGE_SIZE, HomeFeedItem, socialService } from "@/services/socialService";
import { FeedCard } from "@/profile/social/FeedCard";
import { ArticleCard, NoteCard } from "@/profile/posts/PostCards";
import { FirstSessionCelebration } from "./FirstSessionCelebration";

export const HOME_FEED_KEY = ["social", "home-feed"] as const;

/** Stable key of a card: two sources share the list, and a repost may sit next to its original. */
export function homeFeedKey(item: HomeFeedItem): string {
  if (item.kind === "SESSION") return `session-${item.session.sessionId}`;
  return item.kind === "REPOST" ? `repost-${item.post.id}` : `post-${item.post.id}`;
}

/**
 * Home feed (GYM-201), under the Home blocks: shared sessions, articles and notes of the accounts
 * followed, most recent first, page by page with « Voir plus ». Offline, what is loaded stays on
 * screen with a note. Profiles, posts and comments open in the Profil tab's stack. GYM-222: a
 * repost is the original card under « X a repartagé », which opens the reposter's profile.
 */
export function HomeFeedSection() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const { isOffline } = useNetworkStatus();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const feedQuery = useInfiniteQuery({
    queryKey: HOME_FEED_KEY,
    queryFn: ({ pageParam }) => socialService.getHomeFeed(pageParam, FEED_PAGE_SIZE),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextBefore ?? undefined,
  });
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll, enabled: !!expandedId });
  const items = feedQuery.data?.pages.flatMap((page) => page.items) ?? [];
  // GYM-241: the celebration goes under the user's own session (their first one, see the component).
  const ownSessionKey = items.find((item) => item.kind === "SESSION" && item.session.mine);
  const celebrationAfter = ownSessionKey ? homeFeedKey(ownSessionKey) : null;

  const openInProfileTab = (screen: string, params: Record<string, unknown>) =>
    navigation.navigate("Profile", { screen, params, initial: false });
  const openProfile = (username: string) => openInProfileTab("PublicProfile", { username });

  return (
    <View testID="home-feed" style={styles.section}>
      <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("social.feedTitle")}</Text>
      {isOffline && items.length > 0 && (
        <Text style={[styles.offline, { color: tokens.textSecondary }]}>{t("social.feedOffline")}</Text>
      )}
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
          onAction={() => openInProfileTab("UserSearch", {})}
        />
      )}
      {items.map((item) => {
        const key = homeFeedKey(item);
        if (item.kind === "SESSION") {
          const feedCard = (
            <FeedCard
              key={key}
              item={item.session}
              expanded={expandedId === key}
              onToggleMuscles={() => setExpandedId((current) => (current === key ? null : key))}
              onOpenProfile={() => openProfile(item.session.username)}
              onOpenComments={() => openInProfileTab("SessionComments", { sessionId: item.session.sessionId })}
              muscles={musclesQuery.data}
            />
          );
          if (key !== celebrationAfter) return feedCard;
          return (
            <View key={key} style={styles.repost}>
              {feedCard}
              <FirstSessionCelebration />
            </View>
          );
        }
        const Card = item.post.type === "ARTICLE" ? ArticleCard : NoteCard;
        const card = (
          <Card
            key={key}
            post={item.post}
            onOpen={() => openInProfileTab("PostDetail", { postId: item.post.id })}
            onOpenProfile={() => openProfile(item.post.authorUsername)}
          />
        );
        if (item.kind !== "REPOST") return card;
        const repostedBy = item.repostedBy;
        return (
          <View key={key} testID={`home-feed-${key}`} style={styles.repost}>
            <Pressable
              onPress={() => openProfile(repostedBy)}
              accessibilityRole="link"
              hitSlop={8}
              style={styles.repostHeader}>
              <Ionicons name="repeat" size={16} color={tokens.textSecondary} />
              <Text style={[styles.repostLabel, { color: tokens.textSecondary }]}>
                {t("posts.repostedBy", { username: repostedBy })}
              </Text>
            </Pressable>
            {card}
          </View>
        );
      })}
      {feedQuery.hasNextPage && (
        <Button
          testID="home-feed-more"
          compact
          variant="plain"
          label={t("friendProfile.loadMore")}
          loading={feedQuery.isFetchingNextPage}
          disabled={isOffline}
          onPress={() => feedQuery.fetchNextPage()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  title: { ...typography.headline },
  offline: { ...typography.caption },
  repost: { gap: spacing.xs },
  repostHeader: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44 },
  repostLabel: { ...typography.caption, fontWeight: "600" },
});
