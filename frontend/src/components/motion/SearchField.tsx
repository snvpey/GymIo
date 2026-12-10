import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleProp, StyleSheet, TextInput, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle } from "react-native-svg";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * Search field with command-palette motion (motion.dev react-command-palette): the magnifier tilts
 * and grows when the field gets focus, turns into a spinning arc while results load, and a clear
 * button pops in as soon as there is text. Used by every exercise search.
 */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  busy,
  autoFocus,
  style,
  testID,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  busy?: boolean;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const focus = useRef(new Animated.Value(0)).current;
  const loading = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const clear = useRef(new Animated.Value(value ? 1 : 0)).current;
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const animate = (target: Animated.Value, toValue: number) => {
    if (reducedMotion) {
      target.setValue(toValue);
      return;
    }
    Animated.spring(target, { toValue, damping: 14, stiffness: 220, useNativeDriver: true }).start();
  };

  useEffect(() => animate(focus, focused ? 1 : 0), [focused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => animate(clear, value ? 1 : 0), [value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    animate(loading, busy ? 1 : 0);
    if (!busy || reducedMotion) return undefined;
    spin.setValue(0);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 750, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const iconRotate = focus.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-14deg"] });
  const iconScale = focus.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const magnifierOpacity = loading.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const arcRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <View
      style={[
        styles.field,
        { backgroundColor: tokens.surfaceSecondary, borderColor: focused ? tokens.textSecondary : "transparent" },
        style,
      ]}>
      <View style={styles.iconSlot}>
        <Animated.View style={{ opacity: magnifierOpacity, transform: [{ rotate: iconRotate }, { scale: iconScale }] }}>
          <Ionicons name="search" size={17} color={focused ? tokens.textPrimary : tokens.textSecondary} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.center, { opacity: loading, transform: [{ rotate: arcRotate }] }]}>
          <Svg width={16} height={16} viewBox="0 0 16 16">
            <Circle cx={8} cy={8} r={6} stroke={tokens.textPrimary} strokeWidth={2} strokeLinecap="round" strokeDasharray={[12, 40]} fill="none" />
          </Svg>
        </Animated.View>
      </View>
      <TextInput
        ref={inputRef}
        testID={testID}
        style={[styles.input, { color: tokens.textPrimary }]}
        placeholder={placeholder}
        placeholderTextColor={tokens.textTertiary}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        accessibilityRole="search"
      />
      <Animated.View style={{ opacity: clear, transform: [{ scale: clear }] }} pointerEvents={value ? "auto" : "none"}>
        <Pressable
          onPress={() => {
            onChangeText("");
            inputRef.current?.focus();
          }}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t("common.clearSearch")}
          style={[styles.clear, { backgroundColor: tokens.textTertiary }]}>
          <Ionicons name="close" size={12} color={tokens.surface} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 44,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
  },
  iconSlot: { width: 18, height: 18, alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center", justifyContent: "center" },
  input: { flex: 1, fontSize: typography.callout.fontSize, padding: 0 },
  clear: { width: 18, height: 18, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
});
