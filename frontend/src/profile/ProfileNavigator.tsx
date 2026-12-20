import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { ProfileHomeScreen } from "./ProfileHomeScreen";
import { ProfileSettingsScreen } from "./settings/ProfileSettingsScreen";
import { PublicProfileScreen } from "./social/PublicProfileScreen";
import { SocialConnectionsScreen } from "./social/SocialConnectionsScreen";
import { FeedScreen } from "./social/FeedScreen";
import { SessionCommentsScreen } from "./social/SessionCommentsScreen";
import { UserSearchScreen } from "./social/UserSearchScreen";

const Stack = createNativeStackNavigator();

/**
 * Stack of the Réglages tab (GYM-213, formerly the Profil tab). ProfileHome is the Hero + stats + tabs screen (Confidentialité/Mensurations/Identité). Réglages
 * (Compte, Apparence, Apple Santé) is one StackPanel screen reached from the hero's gear icon or
 * the profile dropdown: its pages drill in inside the panel itself, not as stack routes.
 */
export function ProfileNavigator() {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  return (
    <Stack.Navigator
      // The root tab pager swipes horizontally: that gesture would fight with Réglages' own
      // swipe-back, so it's only enabled on ProfileHome.
      screenListeners={({ navigation, route }) => ({
        focus: () => {
          navigation.getParent()?.setOptions({ swipeEnabled: route.name === "ProfileHome" });
        },
      })}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: tokens.groupedBackground },
        animation: "slide_from_right",
      }}>
      <Stack.Screen name="ProfileHome" component={ProfileHomeScreen} options={{ title: t("tabs.settings") }} />
      <Stack.Screen name="ProfileSettings" component={ProfileSettingsScreen} options={{ title: t("profile.menuSettings") }} />
      {/* GYM-165: account search and profile pages by user name (épique Social). */}
      <Stack.Screen name="UserSearch" component={UserSearchScreen} options={{ title: t("social.searchTitle") }} />
      <Stack.Screen name="PublicProfile" component={PublicProfileScreen} options={{ title: t("social.profileTitle") }} />
      {/* GYM-166: followers, follows, requests and blocked accounts. */}
      <Stack.Screen
        name="SocialConnections"
        component={SocialConnectionsScreen}
        options={{ title: t("social.connectionsTitle") }}
      />
      {/* GYM-167: activity feed, also opened from Home. */}
      <Stack.Screen name="Feed" component={FeedScreen} options={{ title: t("social.feedTitle") }} />
      {/* GYM-168: comments of a shared session. */}
      <Stack.Screen name="SessionComments" component={SessionCommentsScreen} options={{ title: t("social.commentsTitle") }} />
    </Stack.Navigator>
  );
}
