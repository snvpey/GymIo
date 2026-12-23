import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { SkeletonBlock } from "@/components/Skeleton";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { postService } from "@/services/postService";
import { formatDate } from "@/utils/format";
import { postHeadline } from "./postFormat";

export const MY_POSTS_PREVIEW = 5;

/**
 * Profil tab (GYM-202): « Publier » and the user's latest posts, each opening the post (where it
 * can be edited or deleted). Until the home header exists (GYM-200), this is where one publishes.
 */
export function MyPostsSection({ username }: { username: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const postsQuery = useQuery({
    queryKey: ["posts", "author", username],
    queryFn: () => postService.byAuthor(username, 0, MY_POSTS_PREVIEW),
    enabled: !!username,
  });
  const posts = postsQuery.data?.content ?? [];

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: tokens.textSecondary }]}>{t("posts.myPosts")}</Text>
        <Button
          testID="my-posts-publish"
          compact
          variant="secondary"
          label={t("posts.publishAction")}
          onPress={() => navigation.navigate("PostComposer")}
        />
      </View>
      <View style={[styles.card, { backgroundColor: tokens.surface }]}>
        {postsQuery.isLoading && <SkeletonBlock style={styles.skeleton} />}
        {postsQuery.isError && (
          <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("common.loadError")}</Text>
        )}
        {postsQuery.isSuccess && posts.length === 0 && (
          // GYM-238: an invitation with its action instead of a bare sentence.
          <InlineEmptyState
            testID="my-posts-empty"
            icon="create-outline"
            message={t("posts.myPostsEmpty")}
            actionLabel={t("posts.writeFirstNote")}
            onAction={() => navigation.navigate("PostComposer")}
          />
        )}
        {posts.map((post) => (
          <Pressable
            key={post.id}
            testID={`my-post-${post.id}`}
            onPress={() => navigation.navigate("PostDetail", { postId: post.id })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Ionicons
              name={post.type === "ARTICLE" ? "document-text-outline" : "chatbubble-ellipses-outline"}
              size={18}
              color={tokens.textSecondary}
            />
            <View style={styles.rowText}>
              <Text style={{ color: tokens.textPrimary, ...typography.callout }} numberOfLines={1}>
                {postHeadline(post)}
              </Text>
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                {formatDate(post.createdAt, { day: "numeric", month: "short" })}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={tokens.textTertiary} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { ...typography.footnote, textTransform: "uppercase" },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs },
  skeleton: { height: 44, borderRadius: radius.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
  rowText: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
});
