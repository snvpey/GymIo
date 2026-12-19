import React from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { LanguageList } from "@/components/LanguageList";
import { spacing } from "@/theme/tokens";
import { appLocale } from "@/i18n";
import { LANGUAGES } from "@/i18n/languages";
import { setAppLanguage } from "@/i18n/languagePreference";

/** "Langue" page of Réglages (GYM-182): applied at once, no restart, and saved on the device. */
export function LanguageSettings() {
  // Subscribes to language changes, so the selected row follows the tap.
  useTranslation();
  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
      <FadeSlideIn index={1}>
        <LanguageList languages={LANGUAGES} selected={appLocale()} onSelect={setAppLanguage} />
      </FadeSlideIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
});
