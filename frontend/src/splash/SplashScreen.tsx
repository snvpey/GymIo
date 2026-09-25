import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

const HOLD_MS = 900;
const FADE_IN_MS = 500;
// Slightly longer + a real deceleration curve (item 4) instead of the previous linear-ish
// default easing, so the handoff to the app reads as one continuous glide rather than a snap.
const FADE_OUT_MS = 560;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1); // "ease-out-expo" - fast start, soft landing

/** GYMIO wordmark + tagline: fade in, hold, then fade out sideways before the real app appears. */
export function SplashScreen({ onFinished }: { onFinished: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  const opacity = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const exitTranslateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: FADE_IN_MS, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.timing(taglineOpacity, { toValue: 1, duration: 300, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.delay(HOLD_MS),
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: FADE_OUT_MS, easing: EASE_OUT, useNativeDriver: true }),
        // A shorter, softer glide than before (-60 -> -36) paired with the ease-out curve reads as
        // a gentle handoff rather than a sideways flick.
        Animated.timing(exitTranslateX, { toValue: -36, duration: FADE_OUT_MS, easing: EASE_OUT, useNativeDriver: true }),
      ]),
    ]).start(onFinished);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={[
        styles.container,
        { backgroundColor: tokens.background, opacity, transform: [{ translateX: exitTranslateX }] },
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
