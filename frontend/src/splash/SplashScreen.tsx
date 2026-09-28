import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

// Exported so App.tsx can time the Home screen's own rise-from-the-bottom to start exactly
// when the splash begins exiting, instead of guessing/duplicating this timing (item 16).
export const SPLASH_HOLD_MS = 900;
export const SPLASH_FADE_OUT_MS = 560;
const FADE_IN_MS = 500;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1); // "ease-out-expo" - fast start, soft landing

/** GYMIO wordmark + tagline: fade in, hold, then lift up and fade out before the real app appears. */
export function SplashScreen({ onFinished }: { onFinished: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  const opacity = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  // Exits straight up now instead of sideways, so it reads as making way for the Home screen
  // rising into place from below (App.tsx's FadeSlideIn, synced via SPLASH_HOLD_MS) rather than
  // an unrelated sideways flick - one continuous "lift off" motion (item 16).
  const exitTranslateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: FADE_IN_MS, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.timing(taglineOpacity, { toValue: 1, duration: 300, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.delay(SPLASH_HOLD_MS),
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: SPLASH_FADE_OUT_MS, easing: EASE_OUT, useNativeDriver: true }),
        Animated.timing(exitTranslateY, { toValue: -80, duration: SPLASH_FADE_OUT_MS, easing: EASE_OUT, useNativeDriver: true }),
      ]),
    ]).start(onFinished);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={[
        styles.container,
        { backgroundColor: tokens.background, opacity, transform: [{ translateY: exitTranslateY }] },
      ]}>
      <Text style={[styles.title, { color: tokens.textPrimary }]}>GYMIO</Text>
      <Animated.Text style={[styles.tagline, { color: tokens.textSecondary, opacity: taglineOpacity }]}>
        {t("splash.tagline")}
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  title: { ...typography.largeTitle, fontWeight: "800", letterSpacing: 2 },
  tagline: { fontSize: typography.callout.fontSize },
});
