import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Loading state of every button (kokonutui switch-button motion): the sun folds into a moon and
 * back in a loop, its rays folding in as it turns, while a circle spreads out from the middle on
 * each fold, like the theme spreading from the switch. Drawn with plain views (no SVG) so every
 * part runs on the native driver.
 *
 * The moon is the sun's disc with a second disc in the button's own color sliding over it, so
 * `background` must be the color behind the loader (the button's background).
 */
export function SwitchLoader({
  color,
  background,
  size = 20,
  testID = "switch-loader",
}: {
  color: string;
  background: string;
  size?: number;
  testID?: string;
}) {
  const reducedMotion = useReducedMotion();
  const fold = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) {
      fold.setValue(0);
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(ripple, { toValue: 1, duration: 700, useNativeDriver: true }),
          Animated.timing(ripple, { toValue: 0, duration: 700, useNativeDriver: true }),
        ]),
      );
      pulse.start();
      return () => pulse.stop();
    }
    const ease = Easing.inOut(Easing.cubic);
    const foldLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(fold, { toValue: 1, duration: 650, easing: ease, useNativeDriver: true }),
        Animated.delay(120),
        Animated.timing(fold, { toValue: 0, duration: 650, easing: ease, useNativeDriver: true }),
        Animated.delay(120),
      ]),
    );
    const rippleLoop = Animated.loop(
      Animated.timing(ripple, { toValue: 1, duration: 770, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    );
    foldLoop.start();
    rippleLoop.start();
    return () => {
      foldLoop.stop();
      rippleLoop.stop();
    };
  }, [reducedMotion, fold, ripple]);

  const disc = size * 0.46;
  const rayWidth = Math.max(2, size * 0.1);
  const rayLength = size * 0.2;

  const raysRotate = fold.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] });
  const raysScale = fold.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] });
  const raysOpacity = fold.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0, 0] });
  const discScale = fold.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] });
  const discRotate = fold.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-30deg"] });
  const eclipseShift = fold.interpolate({ inputRange: [0, 1], outputRange: [disc, disc * 0.34] });
  const eclipseShiftUp = fold.interpolate({ inputRange: [0, 1], outputRange: [-disc, -disc * 0.34] });

  const rippleScale = ripple.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });
  const rippleOpacity = reducedMotion
    ? ripple.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.45] })
    : ripple.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ripple,
          {
            width: size * 1.9,
            height: size * 1.9,
            borderRadius: size,
            borderColor: color,
            opacity: rippleOpacity,
            transform: [{ scale: rippleScale }],
          },
        ]}
      />

      <Animated.View
        style={[StyleSheet.absoluteFill, { opacity: raysOpacity, transform: [{ rotate: raysRotate }, { scale: raysScale }] }]}>
        {RAYS.map((angle) => (
          <View key={angle} style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${angle}deg` }] }]}>
            <View
              style={{
                position: "absolute",
                top: 0,
                left: (size - rayWidth) / 2,
                width: rayWidth,
                height: rayLength,
                borderRadius: rayWidth / 2,
                backgroundColor: color,
              }}
            />
          </View>
        ))}
      </Animated.View>

      <Animated.View
        style={{
          width: disc,
          height: disc,
          borderRadius: disc / 2,
          overflow: "hidden",
          backgroundColor: color,
          transform: [{ rotate: discRotate }, { scale: discScale }],
        }}>
        <Animated.View
          style={{
            position: "absolute",
            width: disc,
            height: disc,
            borderRadius: disc / 2,
            backgroundColor: background,
            transform: [{ translateX: eclipseShift }, { translateY: eclipseShiftUp }],
          }}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  ripple: { position: "absolute", borderWidth: 1.5 },
});
