import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { ProfileHomeScreen } from "./ProfileHomeScreen";
import { ProfileIdentityScreen } from "./ProfileIdentityScreen";
import { ProfileMeasurementsScreen } from "./ProfileMeasurementsScreen";
import { ProfileAppearanceScreen } from "./ProfileAppearanceScreen";
import { ProfileAccountScreen } from "./ProfileAccountScreen";
import { ProfilePrivacyScreen } from "./ProfilePrivacyScreen";
import { ProfileSubscriptionScreen } from "./ProfileSubscriptionScreen";

const Stack = createNativeStackNavigator();

/**
 * Dedicated pages for each profile section (identity/measurements/appearance/account) instead of
 * one long scroll — native-stack gives native slide transitions and safe-area-correct headers
 * for free, which is exactly what this section needed.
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
      {/* Unlike the other Profile* screens below (which keep the native-stack header - a
          back chevron + centered title fits a drill-down detail screen), the tab ROOT screen
          hides it and draws its own large-title header instead, matching Home/Workouts/
          Exercises/Performance - this is the screen that had fallen out of step with them. */}
      <Stack.Screen name="ProfileHome" component={ProfileHomeScreen} options={{ title: t("tabs.profile"), headerShown: false }} />
      {/* Every Profile* drill-down below also draws its own header (ProfileSubScreenHeader) to
          match the Figma profile mockup's back/title/action-link header, instead of the plain
          native-stack bar these used to keep. */}
      <Stack.Screen
        name="ProfileIdentity"
        component={ProfileIdentityScreen}
        options={{ title: t("profile.menuIdentity"), headerShown: false }}
      />
      <Stack.Screen
        name="ProfileMeasurements"
        component={ProfileMeasurementsScreen}
        options={{ title: t("profile.menuMeasurements"), headerShown: false }}
      />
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
        name="ProfilePrivacy"
        component={ProfilePrivacyScreen}
        options={{ title: t("profile.menuPrivacy"), headerShown: false }}
      />
      <Stack.Screen
        name="ProfileSubscription"
        component={ProfileSubscriptionScreen}
        options={{ title: t("profile.menuSubscription"), headerShown: false }}
      />
    </Stack.Navigator>
  );
}
