import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Total length of the show, then the recap. */
export const CELEBRATION_DURATION_MS = 2000;
/** With Réduire les animations, the final state stays this long (a tap still skips it). */
export const CELEBRATION_STATIC_MS = 1200;

const RIBBON_WIDTH = 28;
const ICONS = ["barbell-outline", "flame-outline", "trophy-outline"] as const;

/**
 * End of session celebration (GYM-209), in GymIo's colors: a ribbon in the theme accent (white in
 * dark, black in light, lime in Débutant, never red or orange) crosses the screen, icons pop and
 * fade, the ribbon comes back and leaves « Bien joué ! » in the middle. About 2 s, once per
 * finished session, before the recap; a tap skips it. Réduire les animations: the final state is
 * shown at once, without motion.
 */
export function CelebrationOverlay({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const doneRef = useRef(false);
  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  // A wave from left to right through the middle of the screen.
  const midY = height / 2;
  const path = `M ${-RIBBON_WIDTH} ${midY + 80} C ${width * 0.3} ${midY - 140}, ${width * 0.7} ${midY + 140}, ${width + RIBBON_WIDTH} ${midY - 80}`;
  const length = width * 1.6 + 300;

  const draw = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const icons = useRef(ICONS.map(() => new Animated.Value(0))).current;
  const text = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) {
      const timer = setTimeout(finish, CELEBRATION_STATIC_MS);
      return () => clearTimeout(timer);
    }
    const pop = (value: Animated.Value) =>
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
        Animated.delay(160),
        Animated.timing(value, { toValue: 2, duration: 220, useNativeDriver: true }),
      ]);
    const animation = Animated.parallel([
      // Ribbon: crosses (0 to 1), leaves (1 to 2), comes back and stays (2 to 3).
      Animated.sequence([
        Animated.timing(draw, { toValue: 1, duration: 550, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.delay(250),
        Animated.timing(draw, { toValue: 2, duration: 400, easing: Easing.in(Easing.cubic), useNativeDriver: false }),
        Animated.timing(draw, { toValue: 3, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      ]),
      Animated.sequence([Animated.delay(250), Animated.stagger(140, icons.map(pop))]),
      Animated.sequence([
        Animated.delay(1350),
        Animated.timing(text, { toValue: 1, duration: 350, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      ]),
    ]);
    animation.start();
    const timer = setTimeout(finish, CELEBRATION_DURATION_MS);
    return () => {
      animation.stop();
      clearTimeout(timer);
    };
    // The show plays once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 0: hidden, 1: drawn, 2: gone past the end, 3: drawn again.
  const dashOffset = draw.interpolate({
    inputRange: [0, 1, 2, 3],
    outputRange: [length, 0, -length, 0],
  });

  return (
    <Pressable
      testID="celebration"
      onPress={finish}
      accessibilityRole="button"
      accessibilityLabel={t("session.celebration")}
      accessibilityHint={t("session.celebrationSkip")}
      style={[StyleSheet.absoluteFill, { backgroundColor: tokens.groupedBackground }]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <AnimatedPath
          d={path}
          stroke={tokens.accent}
          strokeWidth={RIBBON_WIDTH}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${length} ${length}`}
          strokeDashoffset={dashOffset}
        />
      </Svg>
      {!reducedMotion && (
        <View style={styles.icons} pointerEvents="none">
          {ICONS.map((name, index) => {
            const value = icons[index];
            return (
              <Animated.View
                key={name}
                style={{
                  opacity: value.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
                  transform: [{ scale: value.interpolate({ inputRange: [0, 1, 2], outputRange: [0.3, 1, 1.4] }) }],
                }}>
                <Ionicons name={name} size={44} color={tokens.textPrimary} />
              </Animated.View>
            );
          })}
        </View>
      )}
      <View style={styles.center} pointerEvents="none">
        <Animated.View
          testID={reducedMotion ? "celebration-final" : "celebration-text"}
          style={[
            styles.label,
            { backgroundColor: tokens.accent },
            {
              opacity: text,
              transform: [{ scale: text.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
            },
          ]}>
          <Text style={[styles.labelText, { color: tokens.onAccent }]} accessibilityRole="header">
            {t("session.celebrationTitle")}
          </Text>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  icons: {
    position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    paddingBottom: 220,
  },
  center: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  label: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
  labelText: { fontSize: 34, fontWeight: "800", textAlign: "center" },
});
