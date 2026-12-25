import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/Button";
import { useNetworkStatus } from "@/network/useNetworkStatus";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { ArticleCard, NoteCard } from "@/profile/posts/PostCards";
import { DISCOVER_KEY, DISCOVER_PAGE_SIZE, postService } from "@/services/postService";
import { socialService } from "@/services/socialService";
import { showAlert } from "@/utils/alert";
import { HOME_FEED_KEY } from "./HomeFeedSection";
import { SUGGESTIONS_KEY, showsSuggestions } from "./HomeFollowSuggestions";

/**
 * « À découvrir » on Home (GYM-224): notes and articles of public accounts the user does not
 * follow, mixed, with the cards of the feed and « Suivre » on each author. Shown, like
 * « Personnes à suivre », while the user follows fewer than 3 accounts, then it disappears and
 * the feed takes over. Hidden when there is nothing to show (never an empty block).
 */
export function HomeDiscoverSection() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const { isOffline } = useNetworkStatus();
  const [followed, setFollowed] = useState<ReadonlySet<string>>(new Set());

  const statsQuery = useQuery({ queryKey: ["social", "stats"], queryFn: socialService.getFollowStats });
  const wanted = showsSuggestions(statsQuery.data?.following);
  const discoverQuery = useInfiniteQuery({
    queryKey: DISCOVER_KEY,
    queryFn: ({ pageParam }) => postService.discover(pageParam, DISCOVER_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.last ? undefined : lastPage.number + 1),
    enabled: wanted,
  });
  const followMutation = useMutation({
    mutationFn: (username: string) => socialService.follow(username).then(() => username),
    onSuccess: (username) => {
      setFollowed((current) => new Set(current).add(username));
      queryClient.invalidateQueries({ queryKey: ["social", "stats"] });
      queryClient.invalidateQueries({ queryKey: HOME_FEED_KEY });
      // The account leaves « Personnes à suivre »; its posts stay here until the next visit.
      queryClient.invalidateQueries({ queryKey: SUGGESTIONS_KEY });
    },
    onError: () => showAlert(t("social.followError")),
  });
  const posts = discoverQuery.data?.pages.flatMap((page) => page.content) ?? [];

  if (!wanted || posts.length === 0) return null;

  const openInProfileTab = (screen: string, params: Record<string, unknown>) =>
    navigation.navigate("Profile", { screen, params, initial: false });

  return (
    <View testID="home-discover" style={styles.section}>
      <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("home.discoverTitle")}</Text>
      {posts.map((post) => {
        const Card = post.type === "ARTICLE" ? ArticleCard : NoteCard;
        const author = post.authorUsername;
        return (
          <View key={post.id} style={styles.item}>
            <Card
              post={post}
              onOpen={() => openInProfileTab("PostDetail", { postId: post.id })}
              onOpenProfile={() => openInProfileTab("PublicProfile", { username: author })}
            />
            {!followed.has(author) && (
              <Button
                testID={`discover-follow-${post.id}`}
                compact
                variant="secondary"
                icon="person-add-outline"
                label={t("home.discoverFollow", { username: author })}
                loading={followMutation.isPending && followMutation.variables === author}
                disabled={isOffline}
                onPress={() => followMutation.mutate(author)}
              />
            )}
          </View>
        );
      })}
      {discoverQuery.hasNextPage && (
        <Button
          testID="home-discover-more"
          compact
          variant="plain"
          label={t("friendProfile.loadMore")}
          loading={discoverQuery.isFetchingNextPage}
          disabled={isOffline}
          onPress={() => discoverQuery.fetchNextPage()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  title: { ...typography.headline },
  item: { gap: spacing.xs },
});
