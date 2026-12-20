import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { MyProfileScreen } from "./MyProfileScreen";
import { PublicProfileScreen } from "@/profile/social/PublicProfileScreen";
import { SocialConnectionsScreen } from "@/profile/social/SocialConnectionsScreen";
import { UserSearchScreen } from "@/profile/social/UserSearchScreen";
import { PostComposerScreen } from "@/profile/posts/PostComposerScreen";
import { PostDetailScreen } from "@/profile/posts/PostDetailScreen";
import { SessionCommentsScreen } from "@/profile/social/SessionCommentsScreen";
import { NotificationsScreen } from "@/profile/social/NotificationsScreen";
import { ConversationsScreen } from "@/profile/messages/ConversationsScreen";
import { ConversationScreen } from "@/profile/messages/ConversationScreen";

const Stack = createNativeStackNavigator();

/**
 * Stack of the Profil tab (GYM-214). Followers, search and the public preview open inside this
 * tab, so going back returns to the profile instead of the Réglages tab.
 */
export function MyProfileNavigator() {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  return (
    <Stack.Navigator
      // Same rule as the Réglages stack: the tab swipe would fight with the swipe-back.
      screenListeners={({ navigation, route }) => ({
        focus: () => {
          navigation.getParent()?.setOptions({ swipeEnabled: route.name === "MyProfile" });
        },
      })}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: tokens.groupedBackground },
        animation: "slide_from_right",
      }}>
      <Stack.Screen name="MyProfile" component={MyProfileScreen} options={{ title: t("tabs.profile") }} />
      <Stack.Screen name="SocialConnections" component={SocialConnectionsScreen} options={{ title: t("social.connectionsTitle") }} />
      <Stack.Screen name="UserSearch" component={UserSearchScreen} options={{ title: t("social.searchTitle") }} />
      <Stack.Screen name="PublicProfile" component={PublicProfileScreen} options={{ title: t("social.profileTitle") }} />
      {/* GYM-202: publish, read, edit a post. */}
      <Stack.Screen name="PostComposer" component={PostComposerScreen} options={{ title: t("posts.newTitle") }} />
      <Stack.Screen name="PostDetail" component={PostDetailScreen} options={{ title: t("posts.note") }} />
      {/* GYM-201: comments of a session opened from the home feed. */}
      <Stack.Screen name="SessionComments" component={SessionCommentsScreen} options={{ title: t("social.commentsTitle") }} />
      {/* GYM-200: notifications opened from the Home header. */}
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: t("notifications.title") }} />
      {/* GYM-203: private messages, opened from the home header. */}
      <Stack.Screen name="Conversations" component={ConversationsScreen} options={{ title: t("messages.title") }} />
      <Stack.Screen name="Conversation" component={ConversationScreen} options={{ title: t("messages.title") }} />
    </Stack.Navigator>
  );
}
