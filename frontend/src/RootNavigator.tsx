import React, { useEffect, useState } from "react";
import { Platform, ViewStyle } from "react-native";
import { DarkTheme, DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createMaterialTopTabNavigator } from "@react-navigation/material-top-tabs";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { HomeScreen } from "@/home/HomeScreen";
import { WorkoutsScreen } from "@/workouts/WorkoutsScreen";
import { ExercisesScreen } from "@/exercises/ExercisesScreen";
import { PerformanceScreen } from "@/performance/PerformanceScreen";
import { ProfileNavigator } from "@/profile/ProfileNavigator";
import { AuthGate } from "@/auth/AuthGate";
import { OnboardingScreen } from "@/auth/OnboardingScreen";
import { AccountLinkScreen } from "@/auth/AccountLinkScreen";
import { AccountLink, clearAccountLink, readAccountLink, subscribeToAccountLinks } from "@/auth/accountLink";
import { TermsGate } from "@/auth/TermsGate";
import { PermissionsIntroGate } from "@/permissions/PermissionsIntroGate";
import { needsOnboarding, useAuthStore } from "@/auth/useAuthStore";
import { BrandLoader } from "@/splash/BrandLoader";
import { FloatingTabBar } from "@/components/FloatingTabBar";
import { TopBanners } from "@/components/TopBanners";
import { navigationRef } from "@/navigation/navigationRef";
import { sessionService } from "@/services/sessionService";
import { prefetchMainData } from "@/services/prefetch";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { useTheme } from "@/theme/ThemeProvider";

// Material top tabs (not bottom tabs) so the 5 root sections page horizontally with a real
// swipe gesture, like Instagram's bottom-nav sections - the custom FloatingTabBar below is
// still what's rendered on screen, this only swaps the navigator driving the paging.
const Tab = createMaterialTopTabNavigator();

// Web only (GYM-126): the tab view's root is `overflow: hidden` and holds the 5 pages side by side
// (5 x screen width) plus the floating tab bar. The browser can still scroll such a box when it
// moves focus or brings an element into view, and it did: after a few taps its scrollLeft drifted
// (25 to 85 px measured), which shifted every page and pushed the tab bar sideways, up to fully
// off screen. `overflow: clip` cuts the overflow the same way but cannot be scrolled at all.
const TAB_VIEW_WEB_STYLE = Platform.OS === "web" ? ({ overflow: "clip" } as unknown as ViewStyle) : undefined;

/** The five tabs required by the spec: Accueil, Workouts, Exercices, Performance, Profil. */
function MainTabs() {
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      screenOptions={{ swipeEnabled: true, animationEnabled: true }}
      tabBarPosition="bottom"
      style={TAB_VIEW_WEB_STYLE}
      tabBar={(props) => <FloatingTabBar {...props} />}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: t("tabs.home") }} />
      <Tab.Screen name="Workouts" component={WorkoutsScreen} options={{ title: t("tabs.workouts") }} />
      <Tab.Screen name="Exercises" component={ExercisesScreen} options={{ title: t("tabs.exercises") }} />
      <Tab.Screen name="Performance" component={PerformanceScreen} options={{ title: t("tabs.performanceShort") }} />
      <Tab.Screen name="Profile" component={ProfileNavigator} options={{ title: t("tabs.profile") }} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const status = useAuthStore((state) => state.status);
  const onboarding = useAuthStore((state) => needsOnboarding(state.user));
  const restoreSession = useAuthStore((state) => state.restoreSession);
  const queryClient = useQueryClient();
  // A confirmation / reset link opened from an e-mail: handled before anything else.
  const [accountLink, setAccountLink] = useState<AccountLink | null>(() => readAccountLink());

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  // iOS: e-mail links open the app as gymio://app/verify-email?token=... (cold start or running).
  useEffect(() => subscribeToAccountLinks(setAccountLink), []);

  // Rehydrate the "is a workout running" banner state from the server on (re)login/cold start -
  // useActiveSessionStore otherwise only knows about a session THIS app instance started, so a
  // session left IN_PROGRESS from an earlier launch (or another device) would be invisible here
  // even though the backend still considers it running (and would reject a new "start" with
  // session.already-in-progress). Only fills in the store if nothing local is already tracked, so
  // it never clobbers a session just started in this same app instance.
  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    sessionService.getCurrent().then((current) => {
      if (cancelled || !current) return;
      if (useActiveSessionStore.getState().sessionId) return;
      useActiveSessionStore.getState().start(current.id, current.workoutName, current.startedAt);
    });
    return () => {
      cancelled = true;
    };
  }, [status]);

  // Signed out (logout, deleted account, rejected token): the query cache is persisted to disk,
  // so wipe it or the next account on this device would start from the previous one's profile,
  // consents and Home cards.
  useEffect(() => {
    if (status === "unauthenticated") queryClient.clear();
  }, [status, queryClient]);

  // First connection: nothing is cached yet, so fetch the main tabs' data now (GYM-123).
  useEffect(() => {
    if (status === "authenticated") prefetchMainData(queryClient);
  }, [status, queryClient]);

  const navigationTheme = {
    ...(mode === "dark" ? DarkTheme : DefaultTheme),
    colors: {
      ...(mode === "dark" ? DarkTheme.colors : DefaultTheme.colors),
      primary: tokens.accent,
      background: tokens.groupedBackground,
      card: tokens.surface,
      text: tokens.textPrimary,
      border: tokens.separator,
    },
  };

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      {/* Same screen as the splash (wordmark + loader), so a longer restore never shows a second screen. */}
      {status === "restoring" && <BrandLoader />}
      {status !== "restoring" && accountLink && (
        <AccountLinkScreen
          link={accountLink}
          onDone={() => {
            clearAccountLink();
            setAccountLink(null);
          }}
        />
      )}
      {status === "unauthenticated" && !accountLink && <AuthGate />}
      {status === "authenticated" && !accountLink && (
        <TermsGate>
          {/* GYM-161: an account just created by Apple or Google sees only the onboarding. */}
          {onboarding ? (
            <OnboardingScreen />
          ) : (
            // GYM-160: the permissions intro, once per device, before the first screen of the app.
            <PermissionsIntroGate>
              <TopBanners>
                <MainTabs />
              </TopBanners>
            </PermissionsIntroGate>
          )}
        </TermsGate>
      )}
    </NavigationContainer>
  );
}
