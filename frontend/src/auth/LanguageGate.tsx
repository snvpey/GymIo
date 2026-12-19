import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { LanguageList } from "@/components/LanguageList";
import { BrandLoader } from "@/splash/BrandLoader";
import { LANGUAGES } from "@/i18n/languages";
import { loadLanguagePreference, setAppLanguage } from "@/i18n/languagePreference";

/**
 * GYM-182: the language is picked once, on first launch, before the Apple / Google sign-in. The
 * device's language is preselected when the app has it. With a single language registered there
 * is nothing to pick, so the screen is skipped. It can be changed later in Réglages > Langue.
 */
export function LanguageGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ chosen: boolean; code: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadLanguagePreference().then((loaded) => {
      if (!cancelled) setState(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === null) return <BrandLoader />;
  if (!state.chosen) {
    return <LanguagePickerScreen initialCode={state.code} onDone={(code) => setState({ chosen: true, code })} />;
  }
  return <>{children}</>;
}

export function LanguagePickerScreen({ initialCode, onDone }: { initialCode: string; onDone: (code: string) => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState(initialCode);
  const [busy, setBusy] = useState(false);

  // Each tap switches the screen's own texts right away, so the user reads the next step in the
  // language they just picked.
  const select = (code: string) => {
    setSelected(code);
    setAppLanguage(code);
  };

  const confirm = async () => {
    setBusy(true);
    try {
      await setAppLanguage(selected);
    } finally {
      setBusy(false);
      onDone(selected);
    }
  };

  return (
    <View testID="language-picker" style={[styles.screen, { backgroundColor: tokens.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("language.pickerTitle")}</Text>
        <Text style={{ color: tokens.textSecondary, ...typography.body, marginBottom: spacing.lg }}>{t("language.pickerIntro")}</Text>
        <LanguageList languages={LANGUAGES} selected={selected} onSelect={select} />
      </ScrollView>
      <View style={[styles.bottomBar, { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm }]}>
        <Button testID="language-continue" label={t("language.continue")} onPress={confirm} loading={busy} disabled={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl },
  title: { ...typography.largeTitle, marginBottom: spacing.md },
  bottomBar: { padding: spacing.lg, borderTopWidth: 1, gap: spacing.sm },
});
