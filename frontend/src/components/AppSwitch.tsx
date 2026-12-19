import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { isReducedMotion } from "@/hooks/useReducedMotion";
import { SHADOW_COLOR, SWITCH_THUMB_OFF } from "@/theme/fixedColors";
import { mix } from "@/theme/tokens";

const TRACK_WIDTH = 51;
const TRACK_HEIGHT = 31;
const THUMB_SIZE = 27;
const THUMB_INSET = (TRACK_HEIGHT - THUMB_SIZE) / 2;
const THUMB_TRAVEL = TRACK_WIDTH - THUMB_SIZE - THUMB_INSET * 2;
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/**
 * Drop-in replacement for the native <Switch>. On iOS 26 the system switch got wider and shorter,
 * but React Native still lays it out at the old 51x31 size: it was drawn off-centre (higher than
 * the label) and spilled past the card's right edge. This one is drawn by us, so its box is
 * exactly the size it takes on screen, on every iOS version and on Android.
 */
export function AppSwitch({
  value,
  onValueChange,
  disabled,
  testID,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const { tokens } = useTheme();
  const progress = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    if (isReducedMotion()) {
      progress.setValue(value ? 1 : 0);
      return;
    }
    Animated.timing(progress, { toValue: value ? 1 : 0, duration: 220, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [value, progress]);

  // GYM-189: a grey step between the card and the text, like the iOS off track, in every theme.
  const offTrack = mix(tokens.surface, tokens.textPrimary, 0.12);
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, THUMB_TRAVEL] });

  return (
    <Pressable
      testID={testID}
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      style={[styles.track, { backgroundColor: offTrack, opacity: disabled ? 0.5 : 1 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.trackFill, { backgroundColor: tokens.accent, opacity: progress }]} />
      <Animated.View
        style={[
          styles.thumb,
          { backgroundColor: value ? tokens.onAccent : SWITCH_THUMB_OFF, transform: [{ translateX }] },
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    justifyContent: "center",
    flexShrink: 0,
    alignSelf: "center",
  },
  trackFill: { borderRadius: TRACK_HEIGHT / 2 },
  thumb: {
    position: "absolute",
    left: THUMB_INSET,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    shadowColor: SHADOW_COLOR,
    shadowOpacity: 0.2,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
