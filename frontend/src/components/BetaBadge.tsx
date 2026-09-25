import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";

/** Marks a feature as experimental, per the spec's BETA-labeling requirement. */
export function BetaBadge() {
  const { tokens } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={[styles.badge, { backgroundColor: tokens.warning }]}>
      <Text style={styles.text}>{t("badges.beta")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  text: {
    color: "#1C1C1E",
    fontSize: 11,
    fontWeight: "600",
  },
});
