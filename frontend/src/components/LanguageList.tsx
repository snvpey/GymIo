import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { AppLanguage } from "@/i18n/languages";

/**
 * GYM-182: the languages as radio rows, each written in itself ("Deutsch", "Ελληνικά"). Shared by
 * the first-launch picker and Réglages > Langue.
 */
export function LanguageList({
  languages,
  selected,
  onSelect,
}: {
  languages: AppLanguage[];
  selected: string;
  onSelect: (code: string) => void;
}) {
  const { tokens } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: tokens.surface }]} accessibilityRole="radiogroup">
      {languages.map((language, index) => {
        const isSelected = language.code === selected;
        return (
          <Pressable
            key={language.code}
            testID={`language-${language.code}`}
            onPress={() => onSelect(language.code)}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected }}
            accessibilityLanguage={language.code}
            style={[
              styles.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.separator },
              isSelected && { backgroundColor: tokens.surfaceSecondary },
            ]}>
            <Text style={[styles.label, { color: tokens.textPrimary }]}>{language.nativeName}</Text>
            <View
              style={[
                styles.radioOuter,
                { borderColor: isSelected ? tokens.accent : tokens.separator, backgroundColor: isSelected ? tokens.accent : "transparent" },
              ]}>
              {isSelected && <View style={[styles.radioInner, { backgroundColor: tokens.onAccent }]} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.lg },
  label: { flex: 1, fontSize: 17, fontWeight: "500" },
  radioOuter: { width: 20, height: 20, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioInner: { width: 8, height: 8, borderRadius: radius.pill },
});
