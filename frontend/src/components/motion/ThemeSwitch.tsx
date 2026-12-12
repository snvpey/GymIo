import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { radius } from "@/theme/tokens";
import { SHADOW_COLOR } from "@/theme/fixedColors";

// GYM-189: the switch is a little day/night illustration (sky, sun, moon, stars): its colors show
// the mode it switches to, so they do not follow the current theme.
const DAY_SKY = "#D9E6F2";
const NIGHT_SKY = "#1C1C2E";
const DAY_THUMB = "#FFFFFF";
const NIGHT_THUMB = "#3A3A4C";
const SUN_COLOR = "#F5A623";
const MOON_COLOR = "#F2F2F2";
const STAR_COLOR = "#FFFFFF";

const TRACK_WIDTH = 68;
const TRACK_HEIGHT = 36;
const THUMB = 28;
const INSET = (TRACK_HEIGHT - THUMB) / 2;
const TRAVEL = TRACK_WIDTH - THUMB - INSET * 2;

/**
 * Light/dark switch (kokonutui switch-button): the thumb slides across the track while the sun
 * spins out and the moon spins in, and the track itself turns from a pale sky to night. Toggling
 * it sets an explicit light or dark preference (the "Automatique" row stays in Apparence).
 */
export function ThemeSwitch() {
  const { t } = useTranslation();
  const { mode, setPreference } = useTheme();
  const reducedMotion = useReducedMotion();
  const isDark = mode === "dark";
  const progress = useRef(new Animated.Value(isDark ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(isDark ? 1 : 0);
      return;
    }
    Animated.spring(progress, { toValue: isDark ? 1 : 0, damping: 16, stiffness: 180, useNativeDriver: false }).start();
  }, [isDark, reducedMotion, progress]);

  const toggle = () => {
    Haptics.selectionAsync().catch(() => undefined);
    setPreference(isDark ? "light" : "dark");
  };

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] });
  const trackColor = progress.interpolate({ inputRange: [0, 1], outputRange: [DAY_SKY, NIGHT_SKY] });
  const thumbColor = progress.interpolate({ inputRange: [0, 1], outputRange: [DAY_THUMB, NIGHT_THUMB] });
  const sunRotate = progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });
  const moonRotate = progress.interpolate({ inputRange: [0, 1], outputRange: ["-180deg", "0deg"] });
  const sunOpacity = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });
  const moonOpacity = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });
  const starsOpacity = progress.interpolate({ inputRange: [0.4, 1], outputRange: [0, 1], extrapolate: "clamp" });

  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: isDark }}
      accessibilityLabel={t("profile.appearanceDarkToggle")}
      hitSlop={6}>
      <Animated.View style={[styles.track, { backgroundColor: trackColor }]}>
        <Animated.View style={[styles.stars, { opacity: starsOpacity }]}>
          <View style={[styles.star, { top: 9, left: 12 }]} />
          <View style={[styles.star, { top: 20, left: 20, width: 2, height: 2 }]} />
          <View style={[styles.star, { top: 12, left: 27, width: 2, height: 2 }]} />
        </Animated.View>
        <Animated.View style={[styles.thumb, { backgroundColor: thumbColor, transform: [{ translateX }] }]}>
          <Animated.View style={[styles.icon, { opacity: sunOpacity, transform: [{ rotate: sunRotate }] }]}>
            <Ionicons name="sunny" size={17} color={SUN_COLOR} />
          </Animated.View>
          <Animated.View style={[styles.icon, { opacity: moonOpacity, transform: [{ rotate: moonRotate }] }]}>
            <Ionicons name="moon" size={15} color={MOON_COLOR} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: TRACK_WIDTH, height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, padding: INSET, justifyContent: "center" },
  stars: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  star: { position: "absolute", width: 3, height: 3, borderRadius: radius.pill, backgroundColor: STAR_COLOR },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 3,
  },
  icon: { position: "absolute" },
});
