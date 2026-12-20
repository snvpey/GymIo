import React from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { UNREAD_NOTIFICATIONS_KEY, notificationService, unreadBadge } from "@/services/notificationService";
import { UNREAD_MESSAGES_KEY, messageService } from "@/services/messageService";

const BUTTON_SIZE = 44;
/** Same top offset and avatar size as ProfileHeaderButton, so the two line up. */
const TOP_OFFSET = spacing.sm;
const AVATAR_SIZE = 32;
const HIDE_DISTANCE = 64;
const UNREAD_REFRESH_MS = 60_000;

/**
 * Home header (GYM-200), around the avatar button: « + » (publish, GYM-202) next to it on the
 * left, Recherche, Messages (GYM-203) and Notifications on the right, each with its unread count.
 * Hides and comes back with the avatar while scrolling.
 */
export function HomeHeaderActions({ hideProgress }: { hideProgress?: Animated.Value }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const unreadQuery = useQuery({
    queryKey: UNREAD_NOTIFICATIONS_KEY,
    queryFn: notificationService.unreadCount,
    refetchInterval: UNREAD_REFRESH_MS,
  });
  const badge = unreadBadge(unreadQuery.data);
  const unreadMessagesQuery = useQuery({
    queryKey: UNREAD_MESSAGES_KEY,
    queryFn: messageService.unreadCount,
    refetchInterval: UNREAD_REFRESH_MS,
  });
  const messagesBadge = unreadBadge(unreadMessagesQuery.data);

  const open = (screen: string) => navigation.navigate("Profile", { screen, params: {}, initial: false });
  const animatedStyle = hideProgress && {
    opacity: hideProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ translateY: hideProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -HIDE_DISTANCE] }) }],
  };
  // Centered on the avatar's row.
  const top = insets.top + TOP_OFFSET + AVATAR_SIZE / 2 - BUTTON_SIZE / 2;

  return (
    <Animated.View pointerEvents="box-none" style={[styles.bar, { top }, animatedStyle]}>
      <View style={styles.left}>
        <HeaderButton testID="home-header-publish" icon="add" label={t("homeHeader.publish")} onPress={() => open("PostComposer")} />
      </View>
      <View style={styles.right}>
        <HeaderButton testID="home-header-search" icon="search" label={t("homeHeader.search")} onPress={() => open("UserSearch")} />
        <HeaderButton
          testID="home-header-messages"
          icon="chatbubbles-outline"
          label={messagesBadge ? t("homeHeader.messagesUnread", { count: unreadMessagesQuery.data }) : t("homeHeader.messages")}
          onPress={() => open("Conversations")}>
          {messagesBadge && (
            <View testID="home-header-messages-badge" style={[styles.badge, { backgroundColor: tokens.accent }]}>
              <Text style={[styles.badgeText, { color: tokens.onAccent }]}>{messagesBadge}</Text>
            </View>
          )}
        </HeaderButton>
        <HeaderButton
          testID="home-header-notifications"
          icon="notifications-outline"
          label={badge ? t("homeHeader.notificationsUnread", { count: unreadQuery.data }) : t("homeHeader.notifications")}
          onPress={() => open("Notifications")}>
          {badge && (
            <View testID="home-header-badge" style={[styles.badge, { backgroundColor: tokens.accent }]}>
              <Text style={[styles.badgeText, { color: tokens.onAccent }]}>{badge}</Text>
            </View>
          )}
        </HeaderButton>
      </View>
    </Animated.View>
  );
}

function HeaderButton({
  testID,
  icon,
  label,
  onPress,
  children,
}: {
  testID: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  children?: React.ReactNode;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Ionicons name={icon} size={24} color={tokens.textPrimary} />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: spacing.lg + AVATAR_SIZE + spacing.xs,
    right: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 10,
    elevation: 10,
  },
  left: { flexDirection: "row" },
  right: { flexDirection: "row" },
  button: { width: BUTTON_SIZE, height: BUTTON_SIZE, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  badge: {
    position: "absolute",
    top: 6,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: radius.pill,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { ...typography.footnote, fontWeight: "700" },
});
