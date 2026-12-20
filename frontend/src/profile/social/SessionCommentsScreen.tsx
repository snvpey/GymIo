import React, { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { showAlert } from "@/utils/alert";
import { ApiError } from "@/services/apiClient";
import { COMMENT_MAX_LENGTH, SessionComment, socialService } from "@/services/socialService";
import { postService } from "@/services/postService";
import { commentActions } from "./publicProfileFormat";

/** Where the comments live: a shared session (GYM-168) or a note or an article (GYM-220). */
type CommentsTarget = { sessionId: string } | { postId: string };

/** Same calls for both targets; the session ones are the GYM-168 routes, the post ones GYM-220's. */
export function commentsApi(target: CommentsTarget) {
  if ("postId" in target) {
    const id = target.postId;
    return {
      queryKey: ["posts", "comments", id],
      refreshKeys: [["post", id], ["posts"], ["social", "home-feed"]],
      unavailableKey: "posts.unavailable",
      list: () => postService.getComments(id),
      add: (body: string) => postService.addComment(id, body),
      remove: (commentId: string) => postService.deleteComment(id, commentId),
      report: (commentId: string) => postService.reportComment(id, commentId),
    };
  }
  const id = target.sessionId;
  return {
    queryKey: ["social", "comments", id],
    refreshKeys: [["social", "feed"]],
    unavailableKey: "social.sessionUnavailable",
    list: () => socialService.getComments(id),
    add: (body: string) => socialService.addComment(id, body),
    remove: (commentId: string) => socialService.deleteComment(id, commentId),
    report: (commentId: string) => socialService.reportComment(id, commentId),
  };
}

/**
 * Comments of a shared session (GYM-168) or of a post (GYM-220, route params { postId }). A long
 * press on a comment offers what the viewer may do: delete (own comment, or any comment on one's
 * own session or post), report or block the author. A reported comment disappears for the
 * reporter at once.
 */
export function SessionCommentsScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const route = useRoute<{ key: string; name: string; params: CommentsTarget }>();
  const api = commentsApi(route.params);
  const [draft, setDraft] = useState("");
  const queryKey = api.queryKey;

  const commentsQuery = useQuery({ queryKey, queryFn: api.list });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey });
    api.refreshKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
  };
  const addMutation = useMutation({
    mutationFn: (body: string) => api.add(body),
    onSuccess: () => {
      setDraft("");
      refresh();
    },
    onError: () => showAlert(t("social.commentError")),
  });
  const actionMutation = useMutation({
    mutationFn: async ({ action, comment }: { action: "delete" | "report" | "blockAuthor"; comment: SessionComment }) => {
      if (action === "delete") await api.remove(comment.id);
      else if (action === "report") await api.report(comment.id);
      else await socialService.block(comment.authorUsername);
      return action;
    },
    onSuccess: (action) => {
      refresh();
      if (action === "report") showAlert(t("social.commentReported"));
      if (action === "blockAuthor") queryClient.invalidateQueries({ queryKey: ["social"] });
    },
    onError: () => showAlert(t("social.followError")),
  });

  const confirm = (action: "delete" | "report" | "blockAuthor", comment: SessionComment) => {
    const run = () => actionMutation.mutate({ action, comment });
    if (action === "delete") {
      showAlert(t("social.commentDeleteTitle"), undefined, [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("social.commentDelete"), style: "destructive", onPress: run },
      ]);
    } else if (action === "report") {
      showAlert(t("social.commentReportTitle"), t("social.commentReportMessage"), [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("social.commentReport"), style: "destructive", onPress: run },
      ]);
    } else {
      showAlert(t("social.blockTitle"), t("social.blockMessage"), [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("social.block"), style: "destructive", onPress: run },
      ]);
    }
  };

  const openActions = (comment: SessionComment) => {
    const actions = commentActions(comment);
    const labels = { delete: "social.commentDelete", report: "social.commentReport", blockAuthor: "social.blockAuthor" };
    showAlert(t("social.commentActionsTitle"), undefined, [
      ...actions.map((action) => ({
        text: t(labels[action]),
        style: "destructive" as const,
        onPress: () => confirm(action, comment),
      })),
      { text: t("common.cancel"), style: "cancel" as const },
    ]);
  };

  const unavailable = commentsQuery.error instanceof ApiError && commentsQuery.error.problem.status === 404;
  const canSend = draft.trim().length > 0 && !addMutation.isPending;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader title={t("social.commentsTitle")} onBack={() => navigation.goBack()} />

      {commentsQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {commentsQuery.isError && (
        <InlineEmptyState
          icon={unavailable ? "eye-off-outline" : "cloud-offline-outline"}
          message={unavailable ? t(api.unavailableKey) : t("common.loadError")}
          actionLabel={unavailable ? undefined : t("common.retry")}
          onAction={unavailable ? undefined : () => commentsQuery.refetch()}
        />
      )}
      {commentsQuery.data?.length === 0 && <InlineEmptyState icon="chatbubbles-outline" message={t("social.commentsEmpty")} />}

      <FlatList
        style={{ flex: 1 }}
        data={commentsQuery.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md }}
        renderItem={({ item }) => (
          <Pressable
            testID={`comment-${item.id}`}
            onLongPress={() => openActions(item)}
            accessibilityHint={t("common.openDetail")}
            style={styles.comment}>
            <UserAvatar
              avatarUrl={item.authorAvatarUrl}
              displayName={item.authorUsername}
              size={32}
              backgroundColor={tokens.surfaceSecondary}
              textColor={tokens.textPrimary}
            />
            <View style={[styles.bubble, { backgroundColor: tokens.surface }]}>
              <Text style={[styles.author, { color: tokens.textPrimary }]}>{item.authorUsername}</Text>
              <Text style={[styles.body, { color: tokens.textPrimary }]}>{item.body}</Text>
            </View>
            <Pressable
              testID={`comment-${item.id}-actions`}
              onPress={() => openActions(item)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t("social.commentActionsTitle")}>
              <Ionicons name="ellipsis-horizontal" size={18} color={tokens.textSecondary} />
            </Pressable>
          </Pressable>
        )}
      />

      {!unavailable && (
        <View
          style={[
            styles.composer,
            { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
          ]}>
          <TextInput
            testID="comment-input"
            value={draft}
            onChangeText={setDraft}
            placeholder={t("social.commentPlaceholder")}
            placeholderTextColor={tokens.textTertiary}
            maxLength={COMMENT_MAX_LENGTH}
            multiline
            style={[styles.input, { color: tokens.textPrimary, backgroundColor: tokens.surfaceSecondary }]}
            accessibilityLabel={t("social.commentPlaceholder")}
          />
          <Pressable
            testID="comment-send"
            disabled={!canSend}
            onPress={() => addMutation.mutate(draft)}
            accessibilityRole="button"
            accessibilityLabel={t("social.commentSend")}
            style={[styles.send, { backgroundColor: tokens.accent, opacity: canSend ? 1 : 0.4 }]}>
            <Ionicons name="arrow-up" size={18} color={tokens.onAccent} />
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  comment: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  bubble: { flex: 1, borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  author: { ...typography.caption, fontWeight: "600" },
  body: { ...typography.callout },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, maxHeight: 120, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: 16 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
