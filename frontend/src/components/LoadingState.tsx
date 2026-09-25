import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { RibbonLoader } from "./RibbonLoader";

/** Full-screen loading indicator — distinct from EmptyState, which is for "no data", not "loading". */
export function LoadingState({ message }: { message?: string }) {
  const { tokens } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: tokens.background }]}>
      <RibbonLoader size={56} />
      {message && <Text style={[styles.text, { color: tokens.textSecondary }]}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
  text: { fontSize: typography.body.fontSize },
});
