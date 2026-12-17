import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { SwitchLoader } from "./SwitchLoader";
import { ProcessStatus } from "./StatusButton";

/**
 * GYM-195: the save state of a field that saves by itself (no button). Same feedback as
 * StatusButton, the app's one update confirmation: the sun/moon loader while saving, then the
 * check that pops in with a success haptic, or an error the user can tap to try again.
 * Shows nothing while idle.
 */
export function SaveIndicator({ status, onRetry, background }: { status: ProcessStatus; onRetry?: () => void; background: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const pop = useRef(new Animated.Value(1)).current;
  const previous = useRef<ProcessStatus>(status);

  useEffect(() => {
    if (previous.current === status) return;
    previous.current = status;
    if (status === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (status === "error") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    if (status === "success" && !reducedMotion) {
      pop.setValue(0.3);
      Animated.spring(pop, { toValue: 1, damping: 8, stiffness: 260, useNativeDriver: true }).start();
    }
  }, [status, reducedMotion, pop]);

  if (status === "idle") return null;

  if (status === "error") {
    return (
      <Pressable
        testID="save-indicator-error"
        onPress={onRetry}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        style={styles.row}>
        <Ionicons name="alert-circle" size={15} color={tokens.error} />
        <Text style={[styles.label, { color: tokens.error }]}>{t("common.retry")}</Text>
      </Pressable>
    );
  }

  return (
    <View testID={`save-indicator-${status}`} style={styles.row} accessibilityLiveRegion="polite">
      {status === "loading" ? (
        <SwitchLoader color={tokens.textSecondary} background={background} size={14} />
      ) : (
        <Animated.View style={{ transform: [{ scale: pop }] }}>
          <Ionicons name="checkmark-circle" size={15} color={tokens.success} />
        </Animated.View>
      )}
      <Text style={[styles.label, { color: tokens.textSecondary }]}>
        {status === "loading" ? t("common.saving") : t("common.saved")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 20 },
  label: { fontSize: 12, fontWeight: "600" },
});
