import React from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { OrbitLoader, ProgressBar } from "./motion/Loader";

/**
 * Full-screen loading indicator, used where a screen has no skeleton of its own (session restore,
 * AI generation, small sub-screens). Orbit loader with the message breathing under it, plus an
 * indeterminate progress bar - distinct from EmptyState, which is for "no data", not "loading".
 */
export function LoadingState({ message }: { message?: string }) {
  const { tokens } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: tokens.background }]}>
      <OrbitLoader size={64} title={message} />
      <View style={styles.bar}>
        <ProgressBar height={3} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.lg },
  bar: { width: 140 },
});
