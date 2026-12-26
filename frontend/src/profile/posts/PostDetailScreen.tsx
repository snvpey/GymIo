import React, { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "@/components/ScreenHeader";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { DemoAccountBadge } from "@/components/DemoAccountBadge";
import { useTheme } from "@/theme/ThemeProvider";
import { KudosIcon } from "@/profile/social/KudosIcon";
import { lightImpact } from "@/components/motion/haptics";
import { radius, spacing, typography } from "@/theme/tokens";
import { ApiError } from "@/services/apiClient";
import { REPOSTED_BY_KEY, postService } from "@/services/postService";
import { socialService } from "@/services/socialService";
import { showAlert } from "@/utils/alert";
import { formatDate } from "@/utils/format";
import { postActions } from "./postFormat";

/**
 * One note or article (GYM-202). The « ... » menu edits or deletes one's own post, reports or
 * blocks the author of anyone else's. A reported post or a blocked author disappears at once.
 * GYM-220: « Bravo » and comments under the text, like on a shared session. GYM-222: « Repartager »
 * on someone else's public post of a public profile.
 */
export function PostDetailScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<{ key: string; name: string; params: { postId: string } }>();
  const postId = route.params.postId;
  const queryClient = useQueryClient();

  const postQuery = useQuery({
    queryKey: ["post", postId],
    queryFn: () => postService.get(postId),
    retry: (count, error) => !(error instanceof ApiError && error.problem.status === 404) && count < 2,
  });
  const post = postQuery.data;
  const notFound = postQuery.error instanceof ApiError && postQuery.error.problem.status === 404;

  const leave = () => {
    queryClient.removeQueries({ queryKey: ["post", postId] });
    queryClient.invalidateQueries({ queryKey: ["posts"] });
    // GYM-243: the « premier post » step of the Défi de démarrage reads the achievements.
    queryClient.invalidateQueries({ queryKey: ["achievements"] });
    // GYM-215: a post earns Fonte, deleting it takes it back.
    queryClient.invalidateQueries({ queryKey: ["fonte"] });
    navigation.goBack();
  };
  const deleteMutation = useMutation({
    mutationFn: () => postService.remove(postId),
    onSuccess: leave,
    onError: () => showAlert(t("posts.saveError")),
  });
  const reportMutation = useMutation({
    mutationFn: () => postService.report(postId),
    onSuccess: () => {
      showAlert(t("posts.reported"));
      leave();
    },
    onError: () => showAlert(t("social.followError")),
  });
  const blockMutation = useMutation({
    mutationFn: () => socialService.block(post!.authorUsername),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["social"] });
      leave();
    },
    onError: () => showAlert(t("social.followError")),
  });

  const openMenu = () => {
    if (!post) return;
    const buttons = postActions(post).map((action) => {
      switch (action) {
        case "edit":
          return { text: t("posts.edit"), onPress: () => (navigation as any).navigate("PostComposer", { postId }) };
        case "delete":
          return {
            text: t("posts.delete"),
            style: "destructive" as const,
            onPress: () =>
              showAlert(t("posts.deleteTitle"), undefined, [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("posts.delete"), style: "destructive", onPress: () => deleteMutation.mutate() },
              ]),
          };
        case "report":
          return {
            text: t("posts.report"),
            onPress: () =>
              showAlert(t("posts.reportTitle"), t("posts.reportMessage"), [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("posts.report"), style: "destructive", onPress: () => reportMutation.mutate() },
              ]),
          };
        default:
          return {
            text: t("social.blockAuthor"),
            style: "destructive" as const,
            onPress: () =>
              showAlert(t("social.blockTitle"), t("social.blockMessage"), [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("social.block"), style: "destructive", onPress: () => blockMutation.mutate() },
              ]),
          };
      }
    });
    showAlert(t("posts.menuTitle"), undefined, [...buttons, { text: t("common.cancel"), style: "cancel" as const }]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader title={post?.type === "ARTICLE" ? t("posts.article") : t("posts.note")} onBack={() => navigation.goBack()} />
      {postQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {postQuery.isError && (
        <InlineEmptyState
          icon={notFound ? "document-outline" : "cloud-offline-outline"}
          message={notFound ? t("posts.unavailable") : t("common.loadError")}
          actionLabel={notFound ? undefined : t("common.retry")}
          onAction={notFound ? undefined : () => postQuery.refetch()}
        />
      )}
      {post && (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
          <View style={styles.authorRow}>
            <UserAvatar
              avatarUrl={post.authorAvatarUrl}
              displayName={post.authorUsername}
              size={40}
              backgroundColor={tokens.surfaceSecondary}
              textColor={tokens.textPrimary}
            />
            <View style={styles.authorText}>
              <View style={styles.authorName}>
                <Text
                  testID="post-author"
                  style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600", flexShrink: 1 }}>
                  {post.authorUsername}
                </Text>
                <DemoAccountBadge demo={post.authorDemo} testID="post-author-demo-badge" />
              </View>
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                {formatDate(post.createdAt, { day: "numeric", month: "short", year: "numeric" })}
                {post.readingMinutes !== null ? ` · ${t("posts.readingMinutes", { count: post.readingMinutes })}` : ""}
                {post.updatedAt ? ` · ${t("posts.edited")}` : ""}
              </Text>
            </View>
            <Pressable
              testID="post-menu"
              onPress={openMenu}
              accessibilityRole="button"
              accessibilityLabel={t("posts.menuTitle")}
              style={styles.menuButton}>
              <Ionicons name="ellipsis-horizontal" size={20} color={tokens.textPrimary} />
            </Pressable>
          </View>

          {post.type === "ARTICLE" && post.imageUrl && (
            <Image source={{ uri: post.imageUrl }} style={styles.cover} accessibilityIgnoresInvertColors />
          )}
          {post.title && (
            <Text testID="post-title" style={{ color: tokens.textPrimary, ...typography.title }}>
              {post.title}
            </Text>
          )}
          {post.subtitle && <Text style={{ color: tokens.textSecondary, ...typography.headline }}>{post.subtitle}</Text>}
          <Text testID="post-body" style={{ color: tokens.textPrimary, ...typography.body }}>
            {post.body}
          </Text>
          {post.type === "NOTE" && post.imageUrl && (
            <Image source={{ uri: post.imageUrl }} style={styles.noteImage} accessibilityIgnoresInvertColors />
          )}
          <PostReactions
            postId={post.id}
            mine={post.mine}
            kudosCount={post.kudosCount}
            viewerGaveKudos={post.viewerGaveKudos}
            commentsCount={post.commentsCount}
            repostsCount={post.repostsCount}
            viewerReposted={post.viewerReposted}
            canRepost={post.canRepost}
            onOpenComments={() => (navigation as any).navigate("SessionComments", { postId: post.id })}
          />
        </ScrollView>
      )}
    </View>
  );
}

/**
 * GYM-220: « Bravo » answers at once and the server's count replaces the guess; the author sees
 * the count only. Counts missing (older backend) show the actions without a number, never a 0.
 */
function PostReactions({
  postId,
  mine,
  kudosCount,
  viewerGaveKudos,
  commentsCount,
  repostsCount,
  viewerReposted,
  canRepost,
  onOpenComments,
}: {
  postId: string;
  mine: boolean;
  kudosCount: number | undefined;
  viewerGaveKudos: boolean | undefined;
  commentsCount: number | undefined;
  repostsCount: number | undefined;
  viewerReposted: boolean | undefined;
  canRepost: boolean | undefined;
  onOpenComments: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const initial = { kudosCount: kudosCount ?? 0, viewerGaveKudos: viewerGaveKudos ?? false };
  const [kudos, setKudos] = useState(initial);
  useEffect(() => setKudos({ kudosCount: kudosCount ?? 0, viewerGaveKudos: viewerGaveKudos ?? false }), [kudosCount, viewerGaveKudos]);
  const kudosMutation = useMutation({
    mutationFn: (give: boolean) => (give ? postService.giveKudos(postId) : postService.removeKudos(postId)),
    onSuccess: (state) => {
      setKudos(state);
      queryClient.invalidateQueries({ queryKey: ["post", postId] });
    },
    onError: () => {
      setKudos(initial);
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
  const kudosLabel = kudos.kudosCount > 0 ? `${t("social.kudos")} · ${kudos.kudosCount}` : t("social.kudos");

  // GYM-222: same pattern as « Bravo ». A count missing (older backend) is never shown as 0.
  const initialRepost = { repostsCount: repostsCount ?? 0, viewerReposted: viewerReposted ?? false };
  const [repost, setRepost] = useState(initialRepost);
  useEffect(
    () => setRepost({ repostsCount: repostsCount ?? 0, viewerReposted: viewerReposted ?? false }),
    [repostsCount, viewerReposted],
  );
  const repostMutation = useMutation({
    mutationFn: (give: boolean) => (give ? postService.repost(postId) : postService.removeRepost(postId)),
    onSuccess: (state) => {
      setRepost(state);
      queryClient.invalidateQueries({ queryKey: ["post", postId] });
      queryClient.invalidateQueries({ queryKey: ["social", "home-feed"] });
      // GYM-235: the Repartages tab of one's profile.
      queryClient.invalidateQueries({ queryKey: REPOSTED_BY_KEY });
    },
    onError: () => {
      setRepost(initialRepost);
      showAlert(t("social.followError"));
    },
  });
  const toggleRepost = () => {
    const give = !repost.viewerReposted;
    setRepost((current) => ({ repostsCount: Math.max(0, current.repostsCount + (give ? 1 : -1)), viewerReposted: give }));
    repostMutation.mutate(give);
  };
  const repostLabel = repost.repostsCount > 0 ? `${t("posts.repost")} · ${repost.repostsCount}` : t("posts.repost");
  // Someone else's post: the button while it can be reposted, or to take back one's repost.
  const showRepostButton = !mine && (canRepost === true || repost.viewerReposted);
  const showRepostCount = mine && repostsCount !== undefined && repost.repostsCount > 0;

  return (
    <View testID="post-reactions" style={[styles.reactions, { borderTopColor: tokens.separator }]}>
      {!mine ? (
        <Pressable
          testID="post-kudos"
          onPress={toggleKudos}
          disabled={kudosMutation.isPending}
          accessibilityRole="button"
          accessibilityState={{ selected: kudos.viewerGaveKudos }}
          accessibilityLabel={kudos.viewerGaveKudos ? t("social.kudosGiven") : t("social.kudos")}
          style={styles.reaction}>
          <KudosIcon given={kudos.viewerGaveKudos} />
          <Text style={{ color: tokens.textPrimary, ...typography.callout }}>{kudosLabel}</Text>
        </Pressable>
      ) : (
        kudos.kudosCount > 0 && (
          <View testID="post-kudos-count" style={styles.reaction}>
            <Ionicons name="flame" size={20} color={tokens.textPrimary} />
            <Text style={{ color: tokens.textPrimary, ...typography.callout }}>{kudosLabel}</Text>
          </View>
        )
      )}
      {showRepostButton && (
        <Pressable
          testID="post-repost"
          onPress={toggleRepost}
          disabled={repostMutation.isPending}
          accessibilityRole="button"
          accessibilityState={{ selected: repost.viewerReposted }}
          accessibilityLabel={repost.viewerReposted ? t("posts.reposted") : t("posts.repost")}
          style={styles.reaction}>
          <Ionicons name="repeat" size={20} color={tokens.textPrimary} />
          <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: repost.viewerReposted ? "600" : "400" }}>
            {repostLabel}
          </Text>
        </Pressable>
      )}
      {showRepostCount && (
        <View testID="post-reposts-count" style={styles.reaction}>
          <Ionicons name="repeat" size={20} color={tokens.textPrimary} />
          <Text style={{ color: tokens.textPrimary, ...typography.callout }}>{repostLabel}</Text>
        </View>
      )}
      <Pressable testID="post-comments" onPress={onOpenComments} accessibilityRole="button" style={styles.reaction}>
        <Ionicons name="chatbubble-outline" size={18} color={tokens.textPrimary} />
        <Text style={{ color: tokens.textPrimary, ...typography.callout }}>
          {commentsCount ? `${t("social.commentsTitle")} · ${commentsCount}` : t("social.commentsAction")}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  authorName: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  reactions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.md,
    marginTop: spacing.sm,
  },
  reaction: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44 },
  content: { padding: spacing.lg, gap: spacing.md },
  authorRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  authorText: { flex: 1, gap: 2 },
  menuButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  cover: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.lg },
  noteImage: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.md },
});
