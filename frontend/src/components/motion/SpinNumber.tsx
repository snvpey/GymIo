import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, TextStyle, View } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * "Spin blur" counter (motion.dev fx-spin-blur): every digit is a vertical reel that spins to its
 * new value. React Native has no text blur without a native module, so the motion blur is faked
 * the way film does it: while a reel moves fast it stretches vertically and loses opacity, then
 * snaps back sharp when it lands. Non-digit characters (spaces, commas, units, "—") are static.
 *
 * `value` is formatted by the caller (e.g. toLocaleString("fr-FR")) so grouping stays French.
 */
export function SpinNumber({
  value,
  style,
  testID,
}: {
  value: string | number;
  style: TextStyle;
  testID?: string;
}) {
  const text = String(value);
  const fontSize = style.fontSize ?? 17;
  const lineHeight = style.lineHeight ?? Math.round(fontSize * 1.18);
  const chars = text.split("");

  return (
    <View style={styles.row} accessible accessibilityLabel={text} testID={testID}>
      {chars.map((char, index) => {
        // Keyed from the right so the units digit keeps its reel when the number gains a digit.
        const key = `${chars.length - index}`;
        return DIGITS.includes(char) ? (
          <DigitReel key={key} digit={Number(char)} style={style} lineHeight={lineHeight} order={chars.length - index} />
        ) : (
          <Text key={key} style={[style, { lineHeight }]}>
            {char}
          </Text>
        );
      })}
    </View>
  );
}

function DigitReel({ digit, style, lineHeight, order }: { digit: number; style: TextStyle; lineHeight: number; order: number }) {
  const reducedMotion = useReducedMotion();
  // Starts from 0 so the first render also spins up to the real value.
  const position = useRef(new Animated.Value(reducedMotion ? digit : 0)).current;
  const blur = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) {
      position.setValue(digit);
      return;
    }
    const duration = 520 + order * 70;
    Animated.parallel([
      Animated.timing(position, {
        toValue: digit,
        duration,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(blur, { toValue: 1, duration: duration * 0.25, useNativeDriver: true }),
        Animated.timing(blur, { toValue: 0, duration: duration * 0.75, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
    ]).start();
  }, [digit, order, reducedMotion, position, blur]);

  const translateY = position.interpolate({ inputRange: [0, 9], outputRange: [0, -9 * lineHeight] });
  const scaleY = blur.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] });
  const opacity = blur.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] });

  return (
    <View style={{ height: lineHeight, overflow: "hidden" }}>
      {/* Invisible copy of the target digit sizes the slot (tabular figures keep widths equal). */}
      <Text style={[style, styles.tabular, { lineHeight, opacity: 0 }]}>{digit}</Text>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateY }, { scaleY }] }]}>
        {DIGITS.map((d) => (
          <Text key={d} style={[style, styles.tabular, { lineHeight, height: lineHeight, textAlign: "center" }]}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end" },
  tabular: { fontVariant: ["tabular-nums"] },
});
