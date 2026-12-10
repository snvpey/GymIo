import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "./Button";

/** After this long without data, the skeleton gets a "taking longer than expected" + retry. */
export const SLOW_LOADING_MS = 8000;

/**
 * What a screen shows while its data is not there yet (GYM-123): the screen's own skeleton,
 * never a blank screen or a bare spinner. If loading drags on, a short notice with a retry
 * button appears under it, and a failed load shows an error with the same retry instead of a
 * skeleton that never ends.
 */
export function LoadingFallback({
  skeleton,
  isError = false,
  onRetry,
  slowAfterMs = SLOW_LOADING_MS,
}: {
  skeleton: React.ReactNode;
  isError?: boolean;
  onRetry: () => void;
  slowAfterMs?: number;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (isError) return;
    const timer = setTimeout(() => setSlow(true), slowAfterMs);
    return () => clearTimeout(timer);
  }, [isError, slowAfterMs]);

  const retry = () => {
    setSlow(false);
    onRetry();
  };

  if (isError) {
    return (
      <View style={styles.error} testID="loading-error">
        <View style={[styles.iconBadge, { backgroundColor: tokens.surfaceSecondary }]}>
          <Ionicons name="cloud-offline-outline" size={26} color={tokens.textTertiary} />
        </View>
        <Text style={[styles.message, { color: tokens.textSecondary }]} accessibilityRole="alert">
          {t("common.loadError")}
        </Text>
        <Button label={t("common.retry")} onPress={retry} variant="secondary" />
      </View>
    );
  }

  return (
    <View testID="loading-skeleton">
      {skeleton}
      {slow && (
        <View style={styles.slowNotice} testID="loading-slow">
          <Text style={[styles.message, { color: tokens.textSecondary }]} accessibilityRole="alert">
            {t("common.loadingSlow")}
          </Text>
          <Button label={t("common.retry")} onPress={retry} variant="secondary" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  error: { alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
  iconBadge: { width: 56, height: 56, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  message: { fontSize: typography.body.fontSize, textAlign: "center" },
  slowNotice: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.lg },
});
