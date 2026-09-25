import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { EmptyState } from "@/components/EmptyState";
import { Card } from "@/components/Card";
import { performanceService } from "@/services/performanceService";

// Effectively "all" exercises with a recorded best — the vault is a full leaderboard, not just
// the home screen's top-3 preview.
const VAULT_LIMIT = 100;

/** "The Vault" — every exercise's best real estimated 1RM, ranked. Reached from the Home screen's Vault card. */
export function VaultScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const topRecordsQuery = useQuery({
    queryKey: ["top-records", VAULT_LIMIT],
    queryFn: () => performanceService.getTopRecords(VAULT_LIMIT),
  });

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.groupedBackground }]}
      contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl }}>
      <Pressable onPress={onBack}>
        <Text style={[styles.backLink, { color: tokens.accent }]}>{"‹ " + t("workouts.back")}</Text>
      </Pressable>

      <View style={styles.titleRow}>
        <Ionicons name="trophy" size={24} color={tokens.textPrimary} />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("home.vaultTitle")}</Text>
      </View>
      <Text style={{ color: tokens.textSecondary, marginBottom: spacing.md }}>{t("home.vaultSubtitle")}</Text>

      {topRecordsQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {topRecordsQuery.data && topRecordsQuery.data.length === 0 && <EmptyState icon="trophy-outline" message={t("home.vaultEmpty")} />}

      {topRecordsQuery.data && topRecordsQuery.data.length > 0 && (
        <Card>
          {topRecordsQuery.data.map((record, index) => (
            <View key={record.exerciseId}>
              {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
              <View style={styles.recordRow}>
                <Text style={[styles.recordRank, { color: tokens.textSecondary }]}>{String(index + 1).padStart(2, "0")}</Text>
                <View style={styles.recordExercise}>
                  <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }}>
                    {record.exerciseName}
                  </Text>
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                    {new Date(record.achievedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}
                  </Text>
                </View>
                <Text style={{ color: tokens.textPrimary, ...typography.headline }}>
                  {record.estimatedOneRepMaxKg.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg
                </Text>
              </View>
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.lg },
  backLink: { fontSize: typography.body.fontSize, marginBottom: spacing.lg },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: 4 },
  title: { ...typography.title },
  divider: { height: 1 },
  recordRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  recordRank: { fontSize: 13, fontWeight: "800", width: 24 },
  recordExercise: { flex: 1, gap: 2 },
});
