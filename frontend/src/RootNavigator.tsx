import React, { useEffect, useState } from "react";
import { DarkTheme, DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createMaterialTopTabNavigator } from "@react-navigation/material-top-tabs";
import { useTranslation } from "react-i18next";
import { HomeScreen } from "@/home/HomeScreen";
import { WorkoutsScreen } from "@/workouts/WorkoutsScreen";
import { ExercisesScreen } from "@/exercises/ExercisesScreen";
import { PerformanceScreen } from "@/performance/PerformanceScreen";
import { ProfileNavigator } from "@/profile/ProfileNavigator";
import { AuthGate, AuthGateMode } from "@/auth/AuthGate";
import { AccountLinkScreen } from "@/auth/AccountLinkScreen";
import { EmailVerificationBanner } from "@/auth/EmailVerificationBanner";
import { AccountLink, clearAccountLink, readAccountLink, subscribeToAccountLinks } from "@/auth/accountLink";
import { TermsGate } from "@/auth/TermsGate";
import { useAuthStore } from "@/auth/useAuthStore";
import { LoadingState } from "@/components/LoadingState";
import { FloatingTabBar } from "@/components/FloatingTabBar";
import { WorkoutInProgressBanner } from "@/components/WorkoutInProgressBanner";
import { navigationRef } from "@/navigation/navigationRef";
import { sessionService } from "@/services/sessionService";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { useTheme } from "@/theme/ThemeProvider";

// Material top tabs (not bottom tabs) so the 5 root sections page horizontally with a real
// swipe gesture, like Instagram's bottom-nav sections - the custom FloatingTabBar below is
// still what's rendered on screen, this only swaps the navigator driving the paging.
const Tab = createMaterialTopTabNavigator();

/** The five tabs required by the spec: Accueil, Workouts, Exercices, Performance, Profil. */
function MainTabs() {
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      screenOptions={{ swipeEnabled: true, animationEnabled: true }}
      tabBarPosition="bottom"
      tabBar={(props) => <FloatingTabBar {...props} />}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: t("tabs.home") }} />
      <Tab.Screen name="Workouts" component={WorkoutsScreen} options={{ title: t("tabs.workouts") }} />
      <Tab.Screen name="Exercises" component={ExercisesScreen} options={{ title: t("tabs.exercises") }} />
      <Tab.Screen name="Performance" component={PerformanceScreen} options={{ title: t("tabs.performance") }} />
      <Tab.Screen name="Profile" component={ProfileNavigator} options={{ title: t("tabs.profile") }} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const status = useAuthStore((state) => state.status);
  const restoreSession = useAuthStore((state) => state.restoreSession);
  // A confirmation / reset link opened from an e-mail: handled before anything else.
  const [accountLink, setAccountLink] = useState<AccountLink | null>(() => readAccountLink());
  const [authInitialMode, setAuthInitialMode] = useState<AuthGateMode>("welcome");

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
      {status === "restoring" && <LoadingState message={t("common.loading")} />}
      {status !== "restoring" && accountLink && (
        <AccountLinkScreen
          link={accountLink}
          onDone={(afterReset) => {
            clearAccountLink();
            if (afterReset) setAuthInitialMode("login");
            setAccountLink(null);
          }}
        />
      )}
      {status === "unauthenticated" && !accountLink && <AuthGate initialMode={authInitialMode} />}
      {status === "authenticated" && !accountLink && (
        <TermsGate>
          <MainTabs />
          <WorkoutInProgressBanner />
          <EmailVerificationBanner />
        </TermsGate>
      )}
    </NavigationContainer>
  );
}
