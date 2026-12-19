import React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { AuthMonogram } from "./AuthUI";

/**
 * Shared frame for the e-mail login, forgot-password and link screens: back button (or monogram),
 * then a vertically centred column that scrolls when the keyboard is open.
 */
export function AuthScreenLayout({ onBack, children }: { onBack?: () => void; children: React.ReactNode }) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              hitSlop={8}
              accessibilityRole="button"
              style={[styles.backCircle, { backgroundColor: tokens.surface, borderColor: tokens.surfaceSecondary }]}>
              <Ionicons name="arrow-back" size={18} color={tokens.textPrimary} />
            </Pressable>
          ) : (
            <AuthMonogram size={44} />
          )}
        </View>
        <View style={styles.body}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl, gap: spacing.xl },
  topRow: { flexDirection: "row", alignItems: "center", width: "100%" },
  backCircle: { width: 44, height: 44, borderRadius: radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, justifyContent: "center", gap: spacing.xl, width: "100%" },
});
