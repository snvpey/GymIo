import React, { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { scrim } from "@/theme/fixedColors";
import { showAlert } from "@/utils/alert";
import { formatDate } from "@/utils/format";
import { CONVERSATIONS_KEY, Conversation, messageService, mutualFollows } from "@/services/messageService";
import { socialService } from "@/services/socialService";

/**
 * GYM-203: the user's conversations, most recent first, with the unread count. « Nouveau message »
 * lists the accounts that follow the user and are followed back, the only ones messages go to.
 */
export function ConversationsScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [picking, setPicking] = useState(false);
  const conversationsQuery = useQuery({ queryKey: CONVERSATIONS_KEY, queryFn: messageService.conversations });
  const openConversation = (conversation: Conversation) =>
    navigation.navigate("Conversation", { conversationId: conversation.id, username: conversation.username });

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader
        title={t("messages.title")}
        onBack={() => navigation.goBack()}
        actionLabel={t("messages.new")}
        onAction={() => setPicking(true)}
      />
      {conversationsQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {conversationsQuery.isError && (
        <InlineEmptyState
          icon="cloud-offline-outline"
          message={t("common.loadError")}
          actionLabel={t("common.retry")}
          onAction={() => conversationsQuery.refetch()}
        />
      )}
      {conversationsQuery.data?.length === 0 && (
        <InlineEmptyState
          icon="chatbubbles-outline"
          message={t("messages.empty")}
          actionLabel={t("messages.new")}
          onAction={() => setPicking(true)}
        />
      )}
      <FlatList
        data={conversationsQuery.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: insets.bottom + spacing.xl }}
        renderItem={({ item }) => <ConversationRow conversation={item} onPress={() => openConversation(item)} />}
      />
      <NewMessagePicker
        visible={picking}
        onClose={() => setPicking(false)}
        onOpened={(conversation) => {
          setPicking(false);
          openConversation(conversation);
        }}
      />
    </View>
  );
}

function ConversationRow({ conversation, onPress }: { conversation: Conversation; onPress: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const unread = conversation.unreadCount > 0;
  return (
    <Pressable
      testID={`conversation-${conversation.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={unread ? t("messages.rowUnread", { username: conversation.username, count: conversation.unreadCount }) : conversation.username}
      style={({ pressed }) => [styles.row, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
      <UserAvatar
        avatarUrl={conversation.avatarUrl}
        displayName={conversation.username}
        size={44}
        backgroundColor={tokens.surfaceSecondary}
        textColor={tokens.textPrimary}
      />
      <View style={styles.rowText}>
        <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: unread ? "700" : "600" }} numberOfLines={1}>
          {conversation.username}
        </Text>
        {conversation.lastMessage !== null && (
          <Text style={{ color: unread ? tokens.textPrimary : tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
            {conversation.lastMessageMine ? `${t("messages.you")} : ` : ""}
            {conversation.lastMessage}
          </Text>
        )}
      </View>
      <View style={styles.rowSide}>
        {conversation.lastMessageAt && (
          <Text style={{ color: tokens.textTertiary, ...typography.caption }}>
            {formatDate(conversation.lastMessageAt, { day: "numeric", month: "short" })}
          </Text>
        )}
        {unread && (
          <View testID={`conversation-${conversation.id}-unread`} style={[styles.badge, { backgroundColor: tokens.accent }]}>
            <Text style={{ color: tokens.onAccent, ...typography.caption, fontWeight: "700" }}>
              {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

/** Mutual follows only; an account that is not one can't be picked (the backend refuses it too). */
function NewMessagePicker({
  visible,
  onClose,
  onOpened,
}: {
  visible: boolean;
  onClose: () => void;
  onOpened: (conversation: Conversation) => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const followingQuery = useQuery({ queryKey: ["social", "following"], queryFn: socialService.following, enabled: visible });
  const followersQuery = useQuery({ queryKey: ["social", "followers"], queryFn: socialService.followers, enabled: visible });
  const openMutation = useMutation({
    mutationFn: (username: string) => messageService.open(username),
    onSuccess: onOpened,
    onError: () => showAlert(t("messages.openError")),
  });
  const ready = followingQuery.data && followersQuery.data;
  const mutuals = ready ? mutualFollows(followingQuery.data!, followersQuery.data!) : [];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("common.cancel")} />
        <View testID="new-message-picker" style={[styles.sheet, { backgroundColor: tokens.surface }]}>
          <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("messages.new")}</Text>
          <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("messages.mutualOnly")}</Text>
          {!ready && <LoadingState message={t("common.loading")} />}
          {ready && mutuals.length === 0 && (
            <Text testID="new-message-none" style={{ color: tokens.textSecondary, ...typography.callout }}>
              {t("messages.noMutual")}
            </Text>
          )}
          {mutuals.map((profile) => (
            <Pressable
              key={profile.username}
              testID={`new-message-${profile.username}`}
              onPress={() => openMutation.mutate(profile.username)}
              disabled={openMutation.isPending}
              accessibilityRole="button"
              style={({ pressed }) => [styles.pickRow, pressed && styles.pressed]}>
              <UserAvatar
                avatarUrl={profile.avatarUrl}
                displayName={profile.username}
                size={36}
                backgroundColor={tokens.surfaceSecondary}
                textColor={tokens.textPrimary}
              />
              <Text style={{ flex: 1, color: tokens.textPrimary, ...typography.body }}>{profile.username}</Text>
              <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
            </Pressable>
          ))}
          <Button label={t("common.cancel")} variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg },
  rowText: { flex: 1, gap: 2 },
  rowSide: { alignItems: "flex-end", gap: spacing.xs },
  badge: { minWidth: 20, height: 20, borderRadius: radius.pill, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: scrim(0.35) },
  sheet: { padding: spacing.lg, gap: spacing.md, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingBottom: spacing.xxl, maxHeight: "80%" },
  pickRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 48 },
  pressed: { opacity: 0.7 },
});
