import React from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/Button";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { SkeletonBlock } from "@/components/Skeleton";
import { useNetworkStatus } from "@/network/useNetworkStatus";
import { radius, spacing } from "@/theme/tokens";
import { POSTS_PAGE_SIZE, REPOSTED_BY_KEY, postService } from "@/services/postService";
import { ArticleCard, NoteCard } from "./PostCards";

/**
 * Repartages tab of one's Profil tab (GYM-235): the notes and articles the user reposted (GYM-222),
 * most recent repost first, page by page, with the cards of the home feed. A post opens in the
 * Profil stack, its author opens their profile. The tab itself is hidden when there is nothing.
 */
export function MyRepostsSection({ username }: { username: string }) {
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const { isOffline } = useNetworkStatus();
  const repostsQuery = useInfiniteQuery({
    queryKey: [...REPOSTED_BY_KEY, username, "tab"],
    queryFn: ({ pageParam }) => postService.repostedBy(username, pageParam, POSTS_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.last ? undefined : lastPage.number + 1),
    enabled: !!username,
  });
  const posts = repostsQuery.data?.pages.flatMap((page) => page.content) ?? [];

  if (repostsQuery.isLoading) return <SkeletonBlock style={styles.skeleton} />;
  if (repostsQuery.isError && posts.length === 0) {
    return (
      <InlineEmptyState
        icon="cloud-offline-outline"
        message={t("common.loadError")}
        actionLabel={t("common.retry")}
        onAction={() => repostsQuery.refetch()}
      />
    );
  }
  return (
    <View testID="my-profile-reposts-tab" style={styles.list}>
      {posts.map((post) => {
        const Card = post.type === "ARTICLE" ? ArticleCard : NoteCard;
        return (
          <Card
            key={post.id}
            post={post}
            onOpen={() => navigation.navigate("PostDetail", { postId: post.id })}
            onOpenProfile={() => navigation.navigate("PublicProfile", { username: post.authorUsername })}
          />
        );
      })}
      {repostsQuery.hasNextPage && (
        <Button
          testID="my-profile-reposts-more"
          compact
          variant="plain"
          label={t("friendProfile.loadMore")}
          loading={repostsQuery.isFetchingNextPage}
          disabled={isOffline}
          onPress={() => repostsQuery.fetchNextPage()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  skeleton: { height: 180, borderRadius: radius.lg },
});
