import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { MyProfileScreen } from "./MyProfileScreen";
import { PublicProfileScreen } from "@/profile/social/PublicProfileScreen";
import { SocialConnectionsScreen } from "@/profile/social/SocialConnectionsScreen";
import { UserSearchScreen } from "@/profile/social/UserSearchScreen";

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
    </Stack.Navigator>
  );
}
