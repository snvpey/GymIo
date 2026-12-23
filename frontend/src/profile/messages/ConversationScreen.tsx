import React, { useEffect, useRef, useState } from "react";
import { Animated, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { showAlert } from "@/utils/alert";
import { lightImpact } from "@/components/motion/haptics";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ApiError } from "@/services/apiClient";
import {
  CONVERSATIONS_KEY,
  DirectMessage,
  MESSAGE_MAX_LENGTH,
  UNREAD_MESSAGES_KEY,
  messageService,
} from "@/services/messageService";
import { socialService } from "@/services/socialService";

const REFRESH_MS = 15_000;

/**
 * GYM-203: one conversation. Opening it marks the received messages read. A long press on a
 * message of the other account offers to report it (it disappears at once) or to block the
 * account, which cuts the conversation. Without a mutual follow any more, it can be read but not
 * answered.
 */
export function ConversationScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const route = useRoute<{ key: string; name: string; params: { conversationId: string; username?: string } }>();
  const { conversationId, username } = route.params;
  const [draft, setDraft] = useState("");
  const queryKey = ["messages", "conversation", conversationId];

  const conversationQuery = useQuery({
    queryKey,
    queryFn: async () => {
      const result = await messageService.messages(conversationId);
      // Opening marked them read: the badge and the list change.
      queryClient.invalidateQueries({ queryKey: UNREAD_MESSAGES_KEY });
      queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
      return result;
    },
    refetchInterval: REFRESH_MS,
  });
  const conversation = conversationQuery.data?.conversation;
  // GYM-238: the messages already there when the screen opens appear as is; new ones pop in.
  const initialIds = useRef(new Set<string>());
  const seeded = useRef(false);
  if (!seeded.current && conversationQuery.data) {
    for (const message of conversationQuery.data.messages) initialIds.current.add(message.id);
    seeded.current = true;
  }
  const sendMutation = useMutation({
    mutationFn: (body: string) => messageService.send(conversationId, body),
    onSuccess: () => {
      // GYM-238: light tap when the message is sent.
      lightImpact();
      setDraft("");
      queryClient.invalidateQueries({ queryKey });
    },
    onError: () => showAlert(t("messages.sendError")),
  });
  const actionMutation = useMutation({
    mutationFn: async ({ action, message }: { action: "report" | "block"; message: DirectMessage }) => {
      if (action === "report") await messageService.report(message.id);
      else await socialService.block(conversation?.username ?? username ?? "");
      return action;
    },
    onSuccess: (action) => {
      queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
      if (action === "report") {
        showAlert(t("messages.reported"));
        queryClient.invalidateQueries({ queryKey });
      } else {
        queryClient.invalidateQueries({ queryKey: ["social"] });
        navigation.goBack();
      }
    },
    onError: () => showAlert(t("social.followError")),
  });

  const openActions = (message: DirectMessage) => {
    if (message.mine) return;
    showAlert(t("messages.actionsTitle"), undefined, [
      {
        text: t("messages.report"),
        style: "destructive" as const,
        onPress: () =>
          showAlert(t("messages.reportTitle"), t("messages.reportMessage"), [
            { text: t("common.cancel"), style: "cancel" },
            { text: t("messages.report"), style: "destructive", onPress: () => actionMutation.mutate({ action: "report", message }) },
          ]),
      },
      {
        text: t("social.blockAuthor"),
        style: "destructive" as const,
        onPress: () =>
          showAlert(t("social.blockTitle"), t("messages.blockMessage"), [
            { text: t("common.cancel"), style: "cancel" },
            { text: t("social.block"), style: "destructive", onPress: () => actionMutation.mutate({ action: "block", message }) },
          ]),
      },
      { text: t("common.cancel"), style: "cancel" as const },
    ]);
  };

  const unavailable = conversationQuery.error instanceof ApiError && conversationQuery.error.problem.status === 404;
  const canSend = !!conversation?.canSend && draft.trim().length > 0 && !sendMutation.isPending;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader title={conversation?.username ?? username ?? t("messages.title")} onBack={() => navigation.goBack()} />
      {conversationQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {conversationQuery.isError && (
        <InlineEmptyState
          icon={unavailable ? "eye-off-outline" : "cloud-offline-outline"}
          message={unavailable ? t("messages.unavailable") : t("common.loadError")}
          actionLabel={unavailable ? undefined : t("common.retry")}
          onAction={unavailable ? undefined : () => conversationQuery.refetch()}
        />
      )}
      {conversationQuery.data?.messages.length === 0 && <InlineEmptyState icon="chatbubble-outline" message={t("messages.firstMessage")} />}
      <FlatList
        style={{ flex: 1 }}
        data={conversationQuery.data?.messages ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
        renderItem={({ item }) => (
          <MessageAppear animate={!initialIds.current.has(item.id)}>
          <Pressable
            testID={`message-${item.id}`}
            onLongPress={() => openActions(item)}
            delayLongPress={350}
            accessibilityHint={item.mine ? undefined : t("messages.longPressHint")}
            style={[
              styles.bubble,
              item.mine ? styles.mine : styles.theirs,
              { backgroundColor: item.mine ? tokens.accent : tokens.surface },
            ]}>
            <Text style={{ color: item.mine ? tokens.onAccent : tokens.textPrimary, ...typography.body }}>{item.body}</Text>
          </Pressable>
          </MessageAppear>
        )}
      />
      {conversation && !conversation.canSend && (
        <Text testID="conversation-readonly" style={[styles.readonly, { color: tokens.textSecondary }]}>
          {t("messages.notMutual")}
        </Text>
      )}
      {conversation?.canSend && (
        <View style={[styles.composer, { backgroundColor: tokens.surface, paddingBottom: insets.bottom + spacing.sm }]}>
          <TextInput
            testID="conversation-input"
            value={draft}
            onChangeText={setDraft}
            placeholder={t("messages.placeholder")}
            placeholderTextColor={tokens.textTertiary}
            maxLength={MESSAGE_MAX_LENGTH}
            multiline
            style={[styles.input, { color: tokens.textPrimary, backgroundColor: tokens.surfaceSecondary }]}
          />
          <Pressable
            testID="conversation-send"
            onPress={() => sendMutation.mutate(draft)}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={t("messages.send")}
            style={[styles.send, { backgroundColor: canSend ? tokens.accent : tokens.surfaceSecondary }]}>
            <Ionicons name="arrow-up" size={20} color={canSend ? tokens.onAccent : tokens.textTertiary} />
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** GYM-238: a new bubble fades and rises in (shown at once with Réduire les animations). */
function MessageAppear({ animate, children }: { animate: boolean; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const play = animate && !reducedMotion;
  const progress = useRef(new Animated.Value(play ? 0 : 1)).current;
  useEffect(() => {
    if (!play) return;
    Animated.spring(progress, { toValue: 1, damping: 14, stiffness: 220, useNativeDriver: true }).start();
  }, [play, progress]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  return (
    <Animated.View testID={animate ? "message-appear-new" : undefined} style={{ opacity: progress, transform: [{ translateY }, { scale }] }}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: "80%", paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg },
  mine: { alignSelf: "flex-end" },
  theirs: { alignSelf: "flex-start" },
  readonly: { ...typography.caption, textAlign: "center", padding: spacing.md },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  input: { flex: 1, maxHeight: 120, minHeight: 40, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, ...typography.body },
  send: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
});
