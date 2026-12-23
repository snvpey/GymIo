import React, { useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, radius, typography } from "@/theme/tokens";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { useDelayedFlag } from "@/hooks/useDelayedFlag";
import { useAuthStore } from "./useAuthStore";
import { GoogleSignInButton } from "./google/GoogleSignInButton";
import { AppleSignInButton } from "./apple/AppleSignInButton";
import type { AppleCredentialInput } from "@/services/authService";
import { accountErrorMessage } from "./accountErrors";
import { ON_MEDIA, ON_MEDIA_PILL_BACKGROUND, ON_MEDIA_PILL_TEXT, ON_MEDIA_SECONDARY, SCRIM_BASE, VIDEO_BACKDROP, scrim } from "@/theme/fixedColors";

// The brand reel - a dark and a light cut, picked per theme mode (see `themeMode` below).
const BACKGROUND_VIDEO_DARK = require("../../assets/videos/welcome-dark.mp4");
const BACKGROUND_VIDEO_LIGHT = require("../../assets/videos/welcome-light.mp4");

// On top of the 0.35 full-screen scrim: keeps the white labels >= 4.5:1 on the brightest frame of
// the light reel (measured 3.25:1 without it, ~8:1 with it).
const ACTIONS_SCRIM_OPACITY = 0.45;
// GYM-189: the welcome screen sits on a video before any theme is chosen: white sign-in pills
// (the Apple "white" button style) with black text, a black gradient behind the actions.
// GYM-239: these are the « onMedia » colors of fixedColors.ts.

// admin@gymio.app seed account (012-demo-account-seed.yaml) — ~6 months of realistic history,
// only ever present in the dev Liquibase context. Button itself is __DEV__-gated below.
const DEMO_EMAIL = "admin@gymio.app";
const DEMO_PASSWORD = "GymioDemo2026!";

// GYM-197: past this wait, the sign-in says the server is waking up (free Render instance asleep).
export const SERVER_WAKING_HINT_DELAY_MS = 5000;

/**
 * Landing screen for signed-out users: full-bleed looping video, GYMIO wordmark and one button per
 * provider, nothing else (GYM-161). There is no "sign up" versus "sign in" any more: the backend
 * finds the account from the Apple or Google id, or creates it, and a new account then goes
 * through the onboarding (OnboardingScreen) before the app opens.
 * Google needs GOOGLE_CLIENT_ID (backend) and, on iOS, EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID. When it is
 * not configured the button shows a "coming soon" notice instead of failing silently.
 */
export function WelcomeScreen() {
  const { t } = useTranslation();
  const { mode: themeMode } = useTheme();
  const insets = useSafeAreaInsets();
  const login = useAuthStore((state) => state.login);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const loginWithApple = useAuthStore((state) => state.loginWithApple);

  const [devLoggingIn, setDevLoggingIn] = useState(false);
  // An Apple or Google credential is being checked by the backend.
  const [signingIn, setSigningIn] = useState(false);
  const serverWakingUp = useDelayedFlag(signingIn, SERVER_WAKING_HINT_DELAY_MS);

  const player = useVideoPlayer(themeMode === "dark" ? BACKGROUND_VIDEO_DARK : BACKGROUND_VIDEO_LIGHT, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  const notifyComingSoon = () => {
    showAlert(t("auth.comingSoonTitle"), t("auth.comingSoonMessage"));
  };

  // KAN-30: Google Identity Services on the web, native SDK in the app once configured.
  const onGoogleCredential = async (idToken: string) => {
    setSigningIn(true);
    try {
      await loginWithGoogle(idToken);
    } catch (e) {
      showAlert(accountErrorMessage(e, t));
    } finally {
      setSigningIn(false);
    }
  };

  const onAppleCredential = async (credential: AppleCredentialInput) => {
    setSigningIn(true);
    try {
      await loginWithApple(credential);
    } catch (e) {
      showAlert(accountErrorMessage(e, t));
    } finally {
      setSigningIn(false);
    }
  };

  // The provider sheet itself failed (no network, misconfigured client...). Cancel is silent.
  const onSocialError = () => {
    showAlert(t("auth.socialLoginError"));
  };

  const socialPill = (icon: "logo-apple" | "logo-google", label: string, onPress: () => void, testID?: string) => (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={signingIn}
      style={({ pressed }) => [styles.pillButton, styles.socialButton, (pressed || signingIn) && styles.pressed]}>
      <Ionicons name={icon} size={19} color={ON_MEDIA_PILL_TEXT} />
      <Text numberOfLines={1} style={styles.pillButtonLabel}>
        {label}
      </Text>
    </Pressable>
  );

  const devAdminLogin = async () => {
    setDevLoggingIn(true);
    try {
      await login(DEMO_EMAIL, DEMO_PASSWORD);
    } catch {
      showAlert(t("common.error"));
    } finally {
      setDevLoggingIn(false);
    }
  };

  return (
    <View style={styles.container}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
      <View style={[StyleSheet.absoluteFill, styles.scrim]} />
      {/* GYM-142: the bright frames of the reel left "Se connecter" at 3.25:1. This extra scrim
          only darkens the bottom where the actions sit, so the hero keeps its look. */}
      <Svg pointerEvents="none" style={styles.actionsScrim} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="welcomeActionsScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={SCRIM_BASE} stopOpacity={0} />
            <Stop offset="0.45" stopColor={SCRIM_BASE} stopOpacity={ACTIONS_SCRIM_OPACITY} />
            <Stop offset="1" stopColor={SCRIM_BASE} stopOpacity={ACTIONS_SCRIM_OPACITY} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#welcomeActionsScrim)" />
      </Svg>

      <View style={[styles.content, { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.hero}>
          <Text style={styles.wordmark}>GYMIO</Text>
        </View>

        <View style={{ width: "100%", gap: spacing.md }}>
          <View style={{ width: "100%", gap: spacing.sm }}>
            {Platform.OS === "ios" && (
              <FadeSlideIn index={0} distance={16} style={{ width: "100%" }}>
                <AppleSignInButton
                  onCredential={onAppleCredential}
                  onError={onSocialError}
                  renderButton={(onPress) => socialPill("logo-apple", t("auth.loginWithApple"), onPress, "welcome-apple-login")}
                />
              </FadeSlideIn>
            )}
            <FadeSlideIn index={Platform.OS === "ios" ? 1 : 0} distance={16} style={{ width: "100%" }}>
              <GoogleSignInButton
                onCredential={onGoogleCredential}
                onError={onSocialError}
                renderButton={(onPress) => socialPill("logo-google", t("auth.loginWithGoogle"), onPress, "welcome-google-login")}
                fallback={socialPill("logo-google", t("auth.loginWithGoogle"), notifyComingSoon)}
              />
            </FadeSlideIn>
          </View>

          {serverWakingUp && (
            <View testID="welcome-server-waking" accessibilityLiveRegion="polite" style={styles.wakingRow}>
              <ActivityIndicator size="small" color={ON_MEDIA} />
              <Text style={styles.wakingLabel}>{t("auth.serverWakingUp")}</Text>
            </View>
          )}

          {__DEV__ && (
            <Pressable onPress={devAdminLogin} disabled={devLoggingIn} hitSlop={8} style={styles.devRow}>
              <Text style={styles.devLabel}>{devLoggingIn ? "…" : t("auth.devAdminLogin")}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: VIDEO_BACKDROP },
  // Buttons/text sit on a video, not app chrome, so they intentionally use fixed white/black
  // rather than theme tokens — matches the reference regardless of light/dark preference.
  scrim: { backgroundColor: scrim(0.35) },
  actionsScrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "45%" },
  content: {
    flex: 1,
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.xl,
  },
  hero: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xxl },
  wordmark: { color: ON_MEDIA, ...typography.largeTitle, fontSize: 44, fontWeight: "800", letterSpacing: 0.5 },
  tagline: { color: ON_MEDIA, ...typography.headline, textAlign: "center" },
  pillButton: {
    width: "100%",
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: ON_MEDIA_PILL_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  socialButton: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg },
  pillButtonLabel: { color: ON_MEDIA_PILL_TEXT, fontSize: 15, fontWeight: "700", flexShrink: 1 },
  pressed: { opacity: 0.85 },
  wakingRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  wakingLabel: { color: ON_MEDIA, ...typography.caption, textAlign: "center", flexShrink: 1 },
  devRow: { width: "100%", alignItems: "center", paddingTop: spacing.md },
  devLabel: { color: ON_MEDIA_SECONDARY, fontSize: 12, fontWeight: "600" },
});
