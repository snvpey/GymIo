import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { OrbitLoader } from "@/components/motion/Loader";
import { buildLabel } from "@/utils/buildInfo";

/**
 * GYMIO wordmark with the orbit loader under it, nothing else. It is the opening screen (inside
 * SplashScreen) and every full-screen wait that can follow it (session restore, terms check), so
 * the app opens on one single screen instead of a slogan screen followed by a loading screen.
 * GYM-192: the branch (or the version in production) is written small at the bottom.
 */
export function BrandLoader() {
  const { tokens } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: tokens.background }]} accessibilityLabel="GymIo">
      <BrandLoaderContent />
    </View>
  );
}

export function BrandLoaderContent() {
  const { tokens } = useTheme();
  return (
    <>
      <Text style={[styles.title, { color: tokens.textPrimary }]}>GYMIO</Text>
      <OrbitLoader size={44} />
      <BuildLabel />
    </>
  );
}

/** Branch in dev and preview, "v0.1.0" in production, pinned to the bottom of the screen. */
function BuildLabel() {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Text
      testID="build-label"
      style={[styles.buildLabel, { color: tokens.textTertiary, bottom: insets.bottom + spacing.lg }]}
      numberOfLines={1}>
      {buildLabel()}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.xl },
  title: { ...typography.largeTitle, fontWeight: "800", letterSpacing: 2 },
  buildLabel: { ...typography.footnote, position: "absolute", left: spacing.lg, right: spacing.lg, textAlign: "center" },
});
