import React, { useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, radius, typography } from "@/theme/tokens";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { useAuthStore } from "./useAuthStore";
import { GoogleSignInButton } from "./google/GoogleSignInButton";
import { AppleSignInButton } from "./apple/AppleSignInButton";
import type { AppleCredentialInput } from "@/services/authService";
import { accountErrorMessage } from "./accountErrors";

// The brand reel - a dark and a light cut, picked per theme mode (see `themeMode` below).
const BACKGROUND_VIDEO_DARK = require("../../assets/videos/welcome-dark.mp4");
const BACKGROUND_VIDEO_LIGHT = require("../../assets/videos/welcome-light.mp4");

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

// On top of the 0.35 full-screen scrim: keeps the white "Se connecter" link >= 4.5:1 on the
// brightest frame of the light reel (measured 3.25:1 without it, ~8:1 with it).
const ACTIONS_SCRIM_OPACITY = 0.45;

// admin@gymio.app seed account (012-demo-account-seed.yaml) — ~6 months of realistic history,
// only ever present in the dev Liquibase context. Button itself is __DEV__-gated below.
const DEMO_EMAIL = "admin@gymio.app";
const DEMO_PASSWORD = "GymioDemo2026!";

type Mode = "initial" | "signin";

/**
 * Landing screen for signed-out users — full-bleed looping video, GYMIO wordmark, and either the
 * "create account" CTA or (once "Sign in" is tapped) the sign-in options, matching the Hinge
 * reference the design was pulled from. E-mail is wired everywhere. Google: web (KAN-30) and
 * native once GOOGLE_CLIENT_ID (backend) and, on iOS, EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID are set.
 * Apple: iOS only. Phone (and Google when not configured) surface a "coming soon" notice instead
 * of failing silently.
 */
export function WelcomeScreen({
  onGoToRegister,
  onGoToEmailLogin,
}: {
  onGoToRegister: () => void;
  onGoToEmailLogin: () => void;
}) {
  const { t } = useTranslation();
  const { mode: themeMode } = useTheme();
  const insets = useSafeAreaInsets();
  const login = useAuthStore((state) => state.login);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const loginWithApple = useAuthStore((state) => state.loginWithApple);

  const [mode, setMode] = useState<Mode>("initial");
  const [devLoggingIn, setDevLoggingIn] = useState(false);
  const createButtonOpacity = useRef(new Animated.Value(1)).current;

  const player = useVideoPlayer(themeMode === "dark" ? BACKGROUND_VIDEO_DARK : BACKGROUND_VIDEO_LIGHT, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  const goToSignIn = () => {
    Animated.timing(createButtonOpacity, { toValue: 0, duration: 220, easing: EASE_OUT, useNativeDriver: true }).start(
      () => setMode("signin"),
    );
  };

  const goToInitial = () => {
    setMode("initial");
    Animated.timing(createButtonOpacity, { toValue: 1, duration: 260, easing: EASE_OUT, useNativeDriver: true }).start();
  };

  const notifyComingSoon = () => {
    showAlert(t("auth.comingSoonTitle"), t("auth.comingSoonMessage"));
  };

  // KAN-30: Google Identity Services on the web, native SDK in the app once configured.
  const onGoogleCredential = async (idToken: string) => {
    try {
      await loginWithGoogle(idToken);
    } catch (e) {
      showAlert(accountErrorMessage(e, t));
    }
  };

  const onAppleCredential = async (credential: AppleCredentialInput) => {
    try {
      await loginWithApple(credential);
    } catch (e) {
      showAlert(accountErrorMessage(e, t));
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
      style={({ pressed }) => [styles.pillButton, styles.socialButton, pressed && styles.pressed]}>
      <Ionicons name={icon} size={19} color="#000000" />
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
            <Stop offset="0" stopColor="#000000" stopOpacity={0} />
            <Stop offset="0.45" stopColor="#000000" stopOpacity={ACTIONS_SCRIM_OPACITY} />
            <Stop offset="1" stopColor="#000000" stopOpacity={ACTIONS_SCRIM_OPACITY} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#welcomeActionsScrim)" />
      </Svg>

      <View style={[styles.content, { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.hero}>
          <Text style={styles.wordmark}>GYMIO</Text>
          <Text style={styles.tagline}>{t("splash.tagline")}</Text>
        </View>

        <View style={{ width: "100%", gap: spacing.md }}>
          {mode === "initial" && (
            <Animated.View style={{ opacity: createButtonOpacity, width: "100%" }}>
              <Pressable onPress={onGoToRegister} style={({ pressed }) => [styles.pillButton, pressed && styles.pressed]}>
                <Text style={styles.pillButtonLabel}>{t("auth.register")}</Text>
              </Pressable>
            </Animated.View>
          )}

          {mode === "signin" && (
            <View style={{ width: "100%", gap: spacing.sm }}>
              {/* The only provider wired to the backend today: e-mail or username + password. */}
              <FadeSlideIn index={0} distance={16} style={{ width: "100%" }}>
                <Pressable
                  testID="welcome-email-login"
                  onPress={onGoToEmailLogin}
                  style={({ pressed }) => [styles.pillButton, styles.socialButton, pressed && styles.pressed]}>
                  <Ionicons name="mail-outline" size={19} color="#000000" />
                  <Text numberOfLines={1} style={styles.pillButtonLabel}>
                    {t("account.loginWithEmail")}
                  </Text>
                </Pressable>
              </FadeSlideIn>
              {Platform.OS === "ios" && (
                <FadeSlideIn index={1} distance={16} style={{ width: "100%" }}>
                  <AppleSignInButton
                    onCredential={onAppleCredential}
                    onError={onSocialError}
                    renderButton={(onPress) => socialPill("logo-apple", t("auth.loginWithApple"), onPress, "welcome-apple-login")}
                  />
                </FadeSlideIn>
              )}
              <FadeSlideIn index={Platform.OS === "ios" ? 2 : 1} distance={16} style={{ width: "100%" }}>
                <GoogleSignInButton
                  onCredential={onGoogleCredential}
                  onError={onSocialError}
                  renderButton={(onPress) => socialPill("logo-google", t("auth.loginWithGoogle"), onPress, "welcome-google-login")}
                  fallback={socialPill("logo-google", t("auth.loginWithGoogle"), notifyComingSoon)}
                />
              </FadeSlideIn>
              <FadeSlideIn index={Platform.OS === "ios" ? 3 : 2} distance={16} style={{ width: "100%" }}>
                <Pressable
                  onPress={notifyComingSoon}
                  style={({ pressed }) => [styles.pillButton, styles.socialButton, pressed && styles.pressed]}>
                  <Ionicons name="call-outline" size={19} color="#000000" />
                  <Text numberOfLines={1} style={styles.pillButtonLabel}>
                    {t("auth.loginWithPhone")}
                  </Text>
                </Pressable>
              </FadeSlideIn>
            </View>
          )}

          <Pressable onPress={mode === "initial" ? goToSignIn : goToInitial} hitSlop={8} style={styles.linkRow}>
            <Text style={styles.linkLabel}>{mode === "initial" ? t("auth.login") : t("auth.back")}</Text>
          </Pressable>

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
  container: { flex: 1, backgroundColor: "#000000" },
  // Buttons/text sit on a video, not app chrome, so they intentionally use fixed white/black
  // rather than theme tokens — matches the reference regardless of light/dark preference.
  scrim: { backgroundColor: "rgba(0,0,0,0.35)" },
  actionsScrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "45%" },
  content: {
    flex: 1,
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.xl,
  },
  hero: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xxl },
  wordmark: { color: "#FFFFFF", ...typography.largeTitle, fontSize: 44, fontWeight: "800", letterSpacing: 0.5 },
  tagline: { color: "#FFFFFF", ...typography.headline, textAlign: "center" },
  pillButton: {
    width: "100%",
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  socialButton: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg },
  pillButtonLabel: { color: "#000000", fontSize: 16, fontWeight: "700", flexShrink: 1 },
  pressed: { opacity: 0.85 },
  linkRow: { width: "100%", alignItems: "center", paddingVertical: spacing.sm },
  linkLabel: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  devRow: { width: "100%", alignItems: "center", paddingTop: spacing.md },
  devLabel: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: "600" },
});
