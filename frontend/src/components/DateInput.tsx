import React, { useEffect, useState } from "react";
import { StyleProp, TextInput, TextStyle } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { useTranslation } from "react-i18next";

function digitsToDisplay(digits: string): string {
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 8);
  return [day, month, year].filter(Boolean).join("/");
}

function digitsToIso(digits: string): string | null {
  if (digits.length !== 8) return null;
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 8);
  return `${year}-${month}-${day}`;
}

function isoToDigits(iso: string | null): string {
  if (!iso) return "";
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return "";
  return `${day}${month}${year}`;
}

/**
 * Typing "jjmmaaaa" auto-formats to "jj/mm/aaaa" as you go — no manual "/" needed.
 * Keeps the partial digits in local state while typing (an incomplete date has no ISO
 * form yet) and only reports an ISO YYYY-MM-DD string to the parent once all 8 digits
 * are entered — null otherwise, including while cleared or mid-edit.
 */
export function DateInput({
  value,
  onChange,
  onBlur,
  autoFocus,
  style,
}: {
  value: string | null;
  onChange: (isoDate: string | null) => void;
  onBlur?: () => void;
  autoFocus?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const { tokens } = useTheme();
  const { t } = useTranslation();
  const [digits, setDigits] = useState(() => isoToDigits(value));

  useEffect(() => {
    // Only resync from a genuinely external, complete date (e.g. a profile fetch
    // setting the initial value). Ignoring `value === null` here is deliberate:
    // this field itself reports null for every incomplete date while typing, and
    // syncing on that would erase the digits just typed on each keystroke.
    if (value !== null && value !== digitsToIso(digits)) {
      setDigits(isoToDigits(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <TextInput
      style={[{ color: tokens.textPrimary, borderColor: tokens.separator }, style]}
      placeholder={t("common.datePlaceholder")}
      placeholderTextColor={tokens.textTertiary}
      keyboardType="number-pad"
      maxLength={10}
      autoFocus={autoFocus}
      onBlur={onBlur}
      value={digitsToDisplay(digits)}
      onChangeText={(text) => {
        const nextDigits = text.replace(/\D/g, "").slice(0, 8);
        setDigits(nextDigits);
        onChange(digitsToIso(nextDigits));
      }}
    />
  );
}
