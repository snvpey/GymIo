import React from "react";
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
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { ApiError } from "@/services/apiClient";
import { postService } from "@/services/postService";
import { socialService } from "@/services/socialService";
import { showAlert } from "@/utils/alert";
import { formatDate } from "@/utils/format";
import { postActions } from "./postFormat";

/**
 * One note or article (GYM-202). The « ... » menu edits or deletes one's own post, reports or
 * blocks the author of anyone else's. A reported post or a blocked author disappears at once.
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
              <Text testID="post-author" style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600" }}>
                {post.authorUsername}
              </Text>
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
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  authorRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  authorText: { flex: 1, gap: 2 },
  menuButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  cover: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.lg },
  noteImage: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.md },
});
