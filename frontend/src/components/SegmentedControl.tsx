import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";

/**
 * Fully custom, JS-styled segmented control — deliberately NOT a wrapper around the native
 * @react-native-segmented-control/segmented-control component anymore. That native control kept
 * its own OS-level chrome underneath our colors whenever the device's system appearance and the
 * app's chosen theme mode disagreed (see the removed `appearance={mode}` workaround), which
 * showed through as a mismatched light-gray SQUARE border around the pill - reported on the
 * Performance tab's "Mes données/Activité/Évolution" bar, inconsistent with every other rounded
 * select-style control in the app (e.g. the Évolution exercise/metric selector fields). Building
 * the pill ourselves with theme tokens removes the native chrome entirely, so it is always
 * rounded and always matches light/dark mode, everywhere this component is used (Performance,
 * BodyMap x2, ExercisesScreen's body selector, IdentityTab's sex field, WorkoutBuilderScreen's
 * variety picker).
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

  return (
    <View style={[styles.track, { backgroundColor: tokens.surfaceSecondary }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[
              styles.segment,
              selected && [styles.segmentSelected, { backgroundColor: tokens.surface }],
            ]}>
            <Text
              numberOfLines={1}
              style={{
                color: selected ? tokens.textPrimary : tokens.textSecondary,
                ...typography.caption,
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
    padding: 2,
    gap: 2,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.sm - 2,
    borderRadius: radius.sm,
  },
  segmentSelected: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
});
