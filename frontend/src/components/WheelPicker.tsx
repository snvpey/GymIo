import React, { useMemo } from "react";
import { Picker } from "@react-native-picker/picker";
import { useTheme } from "@/theme/ThemeProvider";

/** Native wheel picker (iOS UIPickerView) for bounded numeric ranges — weight, height, etc. */
export function WheelPicker({
  value,
  onChange,
  min,
  max,
  step,
  unit,
}: {
  value: number | null;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  unit: string;
}) {
  const { tokens } = useTheme();

  const options = useMemo(() => {
    const values: number[] = [];
    for (let v = min; v <= max; v = Math.round((v + step) * 100) / 100) {
      values.push(v);
    }
    return values;
  }, [min, max, step]);

  const selected = value ?? options[0];

  return (
    <Picker
      selectedValue={selected}
      onValueChange={(itemValue) => onChange(Number(itemValue))}
      style={{ color: tokens.textPrimary }}
      itemStyle={{ color: tokens.textPrimary }}>
      {options.map((option) => (
        <Picker.Item key={option} label={`${option} ${unit}`} value={option} />
      ))}
    </Picker>
  );
}

/**
 * Native wheel picker for a short list of named choices (GYM-232: declared level). Same iOS
 * UIPickerView as WheelPicker: VoiceOver can adjust it (swipe up or down) and reads the choice.
 */
export function OptionWheelPicker<T extends string>({
  value,
  onChange,
  options,
  testID,
  accessibilityLabel,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  testID?: string;
  accessibilityLabel?: string;
}) {
  const { tokens } = useTheme();
  return (
    <Picker
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      selectedValue={value}
      onValueChange={(itemValue) => onChange(itemValue as T)}
      style={{ color: tokens.textPrimary }}
      itemStyle={{ color: tokens.textPrimary }}>
      {options.map((option) => (
        <Picker.Item key={option.value} label={option.label} value={option.value} />
      ))}
    </Picker>
  );
}
