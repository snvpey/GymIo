import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useNetworkStatus } from "@/network/useNetworkStatus";
import { spacing, typography } from "@/theme/tokens";
import { SYSTEM_BANNER_BACKGROUND, SYSTEM_BANNER_TEXT } from "@/theme/fixedColors";

/**
 * Thin banner pinned above everything else (mounted once in App.tsx, outside the navigator, so
 * it shows no matter which screen/tab is on top) whenever the device has no usable network path
 * ("un logo pour quand on a pas de wifi"). Deliberately uses a fixed dark background + white text
 * rather than theme tokens - a status banner like this (similar to iOS/Android's own
 * no-connection banners) needs to read the same regardless of the app's light/dark theme.
 */
export function OfflineBanner() {
  const { isOffline } = useNetworkStatus();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  if (!isOffline) return null;

  return (
    <View style={[styles.banner, { paddingTop: insets.top + spacing.xs }]} pointerEvents="none">
      <Ionicons name="cloud-offline-outline" size={14} color={SYSTEM_BANNER_TEXT} />
      <Text style={styles.text}>{t("common.offlineBanner")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    elevation: 100,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingBottom: spacing.xs,
    paddingHorizontal: spacing.md,
    backgroundColor: SYSTEM_BANNER_BACKGROUND,
  },
  text: {
    color: SYSTEM_BANNER_TEXT,
    ...typography.caption,
    fontSize: 12,
    textAlign: "center",
  },
});
