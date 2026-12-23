import React, { useEffect } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "@/components/ScreenHeader";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { useTheme } from "@/theme/ThemeProvider";
import { ThemeTokens, spacing, typography } from "@/theme/tokens";
import {
  ActivityNotification,
  ActivityNotificationType,
  NOTIFICATIONS_KEY,
  UNREAD_NOTIFICATIONS_KEY,
  notificationService,
} from "@/services/notificationService";
import { formatDate } from "@/utils/format";

const TYPE_ICON: Record<ActivityNotificationType, React.ComponentProps<typeof Ionicons>["name"]> = {
  FOLLOWED: "person-add-outline",
  FOLLOW_REQUEST: "person-outline",
  KUDOS: "flame-outline",
  COMMENT: "chatbubble-outline",
};

/**
 * GYM-238: color of each notification type's icon (categorical palette; the Bravo flame in
 * positive like the Bravo itself). Never red or orange: kept for muscle states and destructive actions.
 */
export function notificationTypeColor(type: ActivityNotificationType, tokens: ThemeTokens): string {
  switch (type) {
    case "FOLLOWED":
      return tokens.categorical[0];
    case "FOLLOW_REQUEST":
      return tokens.categorical[1];
    case "KUDOS":
      return tokens.positive;
    default:
      return tokens.categorical[3];
  }
}

/** i18n key of the sentence of a notification ("{{username}} te suit"). */
export function notificationTextKey(type: ActivityNotificationType): string {
  switch (type) {
    case "FOLLOWED":
      return "notifications.followed";
    case "FOLLOW_REQUEST":
      return "notifications.followRequest";
    case "KUDOS":
      return "notifications.kudos";
    default:
      return "notifications.comment";
  }
}

/**
 * In-app notifications (GYM-200): follows, requests, kudos and comments of the last 30 days, the
 * unread ones marked. Opening the list marks everything as read (the Home badge goes away).
 */
export function NotificationsScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();

  const listQuery = useQuery({ queryKey: NOTIFICATIONS_KEY, queryFn: notificationService.list });
  const seenMutation = useMutation({
    mutationFn: notificationService.markSeen,
    onSuccess: () => queryClient.setQueryData(UNREAD_NOTIFICATIONS_KEY, 0),
  });
  const { mutate: markSeen } = seenMutation;
  // Marked as read once the list has been shown, so the unread dots stay visible this time.
  useEffect(() => {
    if (listQuery.isSuccess) markSeen();
  }, [listQuery.isSuccess, markSeen]);

  const openItem = (item: ActivityNotification) => {
    if (item.type === "FOLLOW_REQUEST") {
      navigation.navigate("SocialConnections", { initialTab: "requests" });
    } else if (item.sessionId) {
      navigation.navigate("SessionComments", { sessionId: item.sessionId });
    } else {
      navigation.navigate("PublicProfile", { username: item.actorUsername });
    }
  };

  const items = listQuery.data?.items ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader title={t("notifications.title")} onBack={() => navigation.goBack()} />
      {listQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {listQuery.isError && (
        <InlineEmptyState
          icon="cloud-offline-outline"
          message={t("common.loadError")}
          actionLabel={t("common.retry")}
          onAction={() => listQuery.refetch()}
        />
      )}
      {listQuery.isSuccess && items.length === 0 && (
        <InlineEmptyState
          testID="notifications-empty"
          icon="notifications-outline"
          message={t("notifications.empty")}
          actionLabel={t("myProfile.findAccounts")}
          onAction={() => navigation.navigate("UserSearch")}
        />
      )}
      <FlatList
        data={items}
        keyExtractor={(item, index) => `${item.type}-${item.actorUsername}-${item.at}-${index}`}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        refreshControl={<RefreshControl refreshing={listQuery.isRefetching} onRefresh={() => { listQuery.refetch(); }} />}
        renderItem={({ item, index }) => (
          <Pressable
            testID={`notification-${index}`}
            onPress={() => openItem(item)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, { borderBottomColor: tokens.separator }, pressed && styles.pressed]}>
            <UserAvatar
              avatarUrl={item.actorAvatarUrl}
              displayName={item.actorUsername}
              size={40}
              backgroundColor={tokens.surfaceSecondary}
              textColor={tokens.textPrimary}
            />
            <View style={styles.text}>
              <Text style={{ color: tokens.textPrimary, ...typography.callout }}>
                {t(notificationTextKey(item.type), { username: item.actorUsername })}
              </Text>
              {item.excerpt && (
                <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={2}>
                  {item.excerpt}
                </Text>
              )}
              <View style={styles.meta}>
                <Ionicons testID={`notification-${index}-icon`} name={TYPE_ICON[item.type]} size={13} color={notificationTypeColor(item.type, tokens)} />
                <Text style={{ color: tokens.textSecondary, ...typography.footnote }}>
                  {formatDate(item.at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </Text>
              </View>
            </View>
            {item.unread && (
              <View
                testID={`notification-${index}-unread`}
                accessibilityLabel={t("notifications.unread")}
                style={[styles.dot, { backgroundColor: tokens.chart }]}
              />
            )}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: 64,
  },
  text: { flex: 1, gap: 2 },
  meta: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: 5 },
  pressed: { opacity: 0.6 },
});
