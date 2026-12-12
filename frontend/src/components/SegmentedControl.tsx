import React, { useEffect, useRef, useState } from "react";
import { Animated, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { SHADOW_COLOR } from "@/theme/fixedColors";

const TRACK_PADDING = 3;
const SEGMENT_GAP = 2;
const SEGMENT_HEIGHT = 36;

/**
 * The app's single segmented control (GYM-137: Exercices, Performance, Profil, builder and forms
 * all use this one). Fully JS-drawn with theme tokens - the native control kept its own OS chrome
 * underneath our colors when the device appearance and the app theme disagreed.
 *
 * "Smooth tab" motion (kokonutui smooth-tab): the selected pill is one shared thumb that slides
 * and springs to the tapped segment instead of each segment toggling its own background. Segments
 * are 36 pt high with a hitSlop that brings the touch target to 44 pt.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const thumbX = useRef(new Animated.Value(0)).current;
  const thumbScale = useRef(new Animated.Value(1)).current;
  const initialised = useRef(false);

  const segmentWidth =
    trackWidth > 0 ? (trackWidth - TRACK_PADDING * 2 - SEGMENT_GAP * (options.length - 1)) / options.length : 0;

  useEffect(() => {
    if (segmentWidth <= 0) return;
    const target = selectedIndex * (segmentWidth + SEGMENT_GAP);
    if (!initialised.current || reducedMotion) {
      thumbX.setValue(target);
      initialised.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(thumbX, { toValue: target, damping: 18, stiffness: 220, mass: 0.8, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(thumbScale, { toValue: 0.94, duration: 90, useNativeDriver: true }),
        Animated.spring(thumbScale, { toValue: 1, damping: 12, stiffness: 260, useNativeDriver: true }),
      ]),
    ]).start();
  }, [selectedIndex, segmentWidth, reducedMotion, thumbX, thumbScale]);

  const onLayout = (event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width);

  return (
    <View onLayout={onLayout} style={[styles.track, { backgroundColor: tokens.surfaceSecondary }]}>
      {segmentWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              width: segmentWidth,
              backgroundColor: tokens.surface,
              transform: [{ translateX: thumbX }, { scale: thumbScale }],
            },
          ]}
        />
      )}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={styles.segment}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={{
                color: selected ? tokens.textPrimary : tokens.textSecondary,
                fontSize: typography.caption.fontSize,
                fontWeight: selected ? "600" : "500",
              }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    borderRadius: radius.md,
    padding: TRACK_PADDING,
    gap: SEGMENT_GAP,
  },
  thumb: {
    position: "absolute",
    top: TRACK_PADDING,
    left: TRACK_PADDING,
    height: SEGMENT_HEIGHT,
    borderRadius: radius.md - TRACK_PADDING,
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  segment: {
    flex: 1,
    height: SEGMENT_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
  },
});
