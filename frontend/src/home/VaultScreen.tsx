import { BackLink } from "@/components/BackLink";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { formatDate, formatDecimal } from "@/utils/format";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { LoadingFallback } from "@/components/LoadingFallback";
import { RankedListSkeleton } from "@/components/ScreenSkeletons";
import { EmptyState } from "@/components/EmptyState";
import { Card } from "@/components/Card";
import { performanceService } from "@/services/performanceService";
import { navigateToWorkouts } from "@/navigation/navigationRef";
import { exerciseDisplayName } from "@/i18n/catalogNames";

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
      <BackLink label={t("workouts.back")} onPress={onBack} />

      <View style={styles.titleRow}>
        <Ionicons name="trophy" size={24} color={tokens.textPrimary} />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("home.vaultTitle")}</Text>
      </View>
      <Text style={{ color: tokens.textSecondary, marginBottom: spacing.md }}>{t("home.vaultSubtitle")}</Text>

      {!topRecordsQuery.data && (
        <LoadingFallback
          skeleton={<RankedListSkeleton />}
          isError={topRecordsQuery.isError}
          onRetry={() => topRecordsQuery.refetch()}
        />
      )}
      {topRecordsQuery.data && topRecordsQuery.data.length === 0 && (
        <EmptyState
          icon="trophy-outline"
          message={t("home.vaultEmptyHint")}
          actionLabel={t("home.streakLogToday")}
          onAction={() => {
            onBack();
            navigateToWorkouts();
          }}
        />
      )}

      {topRecordsQuery.data && topRecordsQuery.data.length > 0 && (
        <Card>
          {topRecordsQuery.data.map((record, index) => (
            <View key={record.exerciseId}>
              {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
              <View style={styles.recordRow}>
                <Text style={[styles.recordRank, { color: tokens.textSecondary }]}>{String(index + 1).padStart(2, "0")}</Text>
                <View style={styles.recordExercise}>
                  <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }}>
                    {exerciseDisplayName(record.exerciseCode, record.exerciseName)}
                  </Text>
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                    {formatDate(record.achievedAt, { day: "numeric", month: "short", year: "numeric" })}
                  </Text>
                </View>
                <Text style={{ color: tokens.textPrimary, ...typography.headline }}>
                  {formatDecimal(Math.round(record.estimatedOneRepMaxKg * 10) / 10)} {t("units.kg")}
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
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: 4 },
  title: { ...typography.title },
  divider: { height: 1 },
  recordRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  recordRank: { fontSize: 13, fontWeight: "800", width: 24 },
  recordExercise: { flex: 1, gap: 2 },
});
