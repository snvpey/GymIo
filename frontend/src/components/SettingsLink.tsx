import React from "react";
import { Linking, Pressable, StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

/**
 * GYM-160: shown by a feature whose permission was refused, so the user can turn it back on in
 * the phone's Settings without the app ever blocking anything.
 */
export function SettingsLink({ testID }: { testID?: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={() => Linking.openSettings().catch(() => undefined)}
      accessibilityRole="link"
      hitSlop={8}
      style={styles.link}>
      <Text style={{ color: tokens.accent, ...typography.callout }}>{t("permissions.openSettings")}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // GYM-239: 44 pt touch target.
  link: { alignSelf: "flex-start", marginTop: spacing.xs, minHeight: 44, justifyContent: "center" },
});
