import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { useAuthStore } from "@/auth/useAuthStore";
import { BrandLoaderContent } from "./BrandLoader";

// Exported so App.tsx can time the Home screen's own rise-from-the-bottom to start when the
// splash begins exiting (item 16).
export const SPLASH_HOLD_MS = 900;
/** GYM-239: hold when the saved session is already restored once the wordmark is in: no need to wait longer. */
export const SPLASH_SHORT_HOLD_MS = 350;
export const SPLASH_FADE_OUT_MS = 560;
const FADE_IN_MS = 300;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1); // "ease-out-expo" - fast start, soft landing

/**
 * Opening screen: the GYMIO wordmark and the loading animation together, no slogan. It used to be
 * a "GYMIO / La flemme, c'est pour les autres" screen followed by a separate loading screen; both
 * are now one. It stays at least SPLASH_HOLD_MS, and as long as the saved session is being
 * restored, then lifts up and fades out while the app rises underneath.
 */
export function SplashScreen({ onFinished }: { onFinished: () => void }) {
  const { tokens } = useTheme();
  const restoring = useAuthStore((state) => state.status === "restoring");
  const [held, setHeld] = useState(false);
  const exiting = useRef(false);
  const restoringRef = useRef(restoring);
  restoringRef.current = restoring;

  const opacity = useRef(new Animated.Value(0)).current;
  const exitTranslateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: FADE_IN_MS, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
    // GYM-239: when the session is already restored after the short hold, the splash leaves then;
    // otherwise it keeps the full hold (and waits for the restore) so it does not flash away.
    const shortTimer = setTimeout(() => {
      if (!restoringRef.current) setHeld(true);
    }, FADE_IN_MS + SPLASH_SHORT_HOLD_MS);
    const timer = setTimeout(() => setHeld(true), FADE_IN_MS + SPLASH_HOLD_MS);
    return () => {
      clearTimeout(shortTimer);
      clearTimeout(timer);
    };
  }, [opacity]);

  useEffect(() => {
    if (!held || restoring || exiting.current) return;
    exiting.current = true;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: SPLASH_FADE_OUT_MS, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(exitTranslateY, { toValue: -80, duration: SPLASH_FADE_OUT_MS, easing: EASE_OUT, useNativeDriver: true }),
    ]).start(onFinished);
  }, [held, restoring, opacity, exitTranslateY, onFinished]);

  return (
    <Animated.View
      style={[styles.container, { backgroundColor: tokens.background, opacity, transform: [{ translateY: exitTranslateY }] }]}>
      <BrandLoaderContent />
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
    gap: spacing.xl,
  },
});
