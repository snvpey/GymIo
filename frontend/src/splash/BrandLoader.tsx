import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { OrbitLoader } from "@/components/motion/Loader";

/**
 * GYMIO wordmark with the orbit loader under it, nothing else. It is the opening screen (inside
 * SplashScreen) and every full-screen wait that can follow it (session restore, terms check), so
 * the app opens on one single screen instead of a slogan screen followed by a loading screen.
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
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.xl },
  title: { ...typography.largeTitle, fontWeight: "800", letterSpacing: 2 },
});
