import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { ProfileHomeScreen } from "./ProfileHomeScreen";
import { ProfileAppearanceScreen } from "./ProfileAppearanceScreen";
import { ProfileAccountScreen } from "./ProfileAccountScreen";
import { ProfileHealthScreen } from "./ProfileHealthScreen";

const Stack = createNativeStackNavigator();

/**
 * ProfileHome is now the shared Hero+StatsBar+Tabs screen (Confidentialité/Mensurations/Identité
 * folded into its own tab switcher - see ProfileHomeScreen and ./tabs) per the updated Figma
 * profile mockup, so this navigator only keeps the real drill-down destinations: Apparence and Compte,
 * reached from the Hero's header icons, and Apple Santé (ProfileHealth, iOS only).
 */
export function ProfileNavigator() {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  return (
    <Stack.Navigator
      // The root Tab.Navigator now supports a horizontal swipe gesture between the 5 tabs
      // (see RootNavigator). That gesture would otherwise fight with any nested navigation
      // inside a sub-page here, so it's only left enabled while sitting on ProfileHome and
      // turned off the moment any deeper profile screen gets focus.
      screenListeners={({ navigation, route }) => ({
        focus: () => {
          navigation.getParent()?.setOptions({ swipeEnabled: route.name === "ProfileHome" });
        },
      })}
      screenOptions={{
        headerStyle: { backgroundColor: tokens.surface },
        headerTintColor: tokens.textPrimary,
        contentStyle: { backgroundColor: tokens.groupedBackground },
      }}>
      {/* The tab ROOT screen hides the native-stack header and draws its own dark Hero header
          instead, matching Home/Workouts/Exercises/Performance. */}
      <Stack.Screen name="ProfileHome" component={ProfileHomeScreen} options={{ title: t("tabs.profile"), headerShown: false }} />
      {/* Apparence and Compte keep their own header (ProfileSubScreenHeader) to match the Figma
          profile mockup's back/title/action-link header. */}
      <Stack.Screen
        name="ProfileAppearance"
        component={ProfileAppearanceScreen}
        options={{ title: t("profile.menuAppearance"), headerShown: false }}
      />
      <Stack.Screen
        name="ProfileAccount"
        component={ProfileAccountScreen}
        options={{ title: t("profile.menuAccount"), headerShown: false }}
      />
      <Stack.Screen
        name="ProfileHealth"
        component={ProfileHealthScreen}
        options={{ title: t("health.title"), headerShown: false }}
      />
    </Stack.Navigator>
  );
}
