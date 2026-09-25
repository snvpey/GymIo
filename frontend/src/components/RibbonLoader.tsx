import React, { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "@/theme/ThemeProvider";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * One continuous stroke: a ~320° loop (the "knot") that closes into a short inward hook (the
 * ribbon's tail tucking through) - reads as a stylized G once fully drawn. Hand-authored in a
 * 100x100 viewBox since there's no Lottie/After-Effects source for the real ribbon-tie artwork
 * yet; tune the curve once someone eyeballs it on device.
 */
const RIBBON_PATH_D = "M74.5 29.4 A32 32 0 1 1 74.5 70.6 L52 70.6 L52 54";
// Generous upper bound on the real path length (not measured via getTotalLength, which needs an
// async native ref round-trip) - safe as long as it's >= the actual length.
const DASH_LENGTH = 220;

const DRAW_MS = 900;
const HOLD_MS = 250;
const UNDRAW_MS = 700;
const PAUSE_MS = 150;
const EASE = Easing.inOut(Easing.ease);

/** Loops draw-on ("ties") then draw-off ("unravels") indefinitely - the app-wide loading mark. */
export function RibbonLoader({ size = 64, color }: { size?: number; color?: string }) {
  const { tokens } = useTheme();
  const strokeColor = color ?? tokens.textPrimary;
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: DRAW_MS, easing: EASE, useNativeDriver: false }),
        Animated.delay(HOLD_MS),
        Animated.timing(progress, { toValue: 0, duration: UNDRAW_MS, easing: EASE, useNativeDriver: false }),
        Animated.delay(PAUSE_MS),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [progress]);

  // strokeDashoffset isn't a transform/opacity prop, so this animation can't run on the native
  // driver - fine, it's a single small vector path.
  const strokeDashoffset = progress.interpolate({ inputRange: [0, 1], outputRange: [DASH_LENGTH, 0] });

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <AnimatedPath
          d={RIBBON_PATH_D}
          stroke={strokeColor}
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray={[DASH_LENGTH, DASH_LENGTH]}
          strokeDashoffset={strokeDashoffset}
        />
      </Svg>
    </View>
  );
}
