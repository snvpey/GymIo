import React from "react";
import RNSegmentedControl from "@react-native-segmented-control/segmented-control";
import { useTheme } from "@/theme/ThemeProvider";

/** Thin wrapper around the native iOS segmented control — reserved for short, single-choice option sets. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { tokens, mode } = useTheme();
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));

  return (
    <RNSegmentedControl
      values={options.map((o) => o.label)}
      selectedIndex={selectedIndex}
      onChange={(event) => onChange(options[event.nativeEvent.selectedSegmentIndex].value)}
      tintColor={tokens.accent}
      fontStyle={{ color: tokens.textPrimary }}
      activeFontStyle={{ color: tokens.onAccent }}
      backgroundColor={tokens.surfaceSecondary}
      // Without this, the native control follows the OS-level system appearance instead of the
      // app's own theme choice — if they disagree, its native chrome (incl. a border) renders for
      // the wrong mode underneath our colors, showing through as a mismatched rectangle outline.
      appearance={mode}
    />
  );
}
