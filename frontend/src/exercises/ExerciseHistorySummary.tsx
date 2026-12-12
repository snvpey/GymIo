import { useQuery } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { RowDivider, Section } from "@/components/Section";
import { performanceService, type LastPerformance, type PersonalRecords } from "@/services/performanceService";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { formatDate, formatDecimal } from "@/utils/format";
import i18n from "@/i18n";

/** "1:05" for 65 s, "45 s" under a minute. */
export function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds} ${i18n.t("units.second")}`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/** One set as read on a gym logbook: "60 kg × 8", "12 reps", "45 s", "20 kg × 45 s". */
export function formatSet(set: LastPerformance["sets"][number], repsLabel: string): string | null {
  const load = set.externalLoadKg != null && set.externalLoadKg > 0 ? `${formatDecimal(set.externalLoadKg)} ${i18n.t("units.kg")}` : null;
  const effort =
    set.repetitions != null
      ? load
        ? String(set.repetitions)
        : `${set.repetitions} ${repsLabel}`
      : set.durationSeconds != null
        ? formatSeconds(set.durationSeconds)
        : null;
  if (load && effort) return `${load} × ${effort}`;
  return load ?? effort;
}

/** Records worth showing for this exercise, best first: charge, 1RM, reps, duration. Empty values are skipped. */
export function recordLines(
  records: PersonalRecords,
  labels: { maxLoad: string; oneRepMax: string; maxReps: string; maxDuration: string; reps: string },
): { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [];
  if (records.maxExternalLoadKg != null && records.maxExternalLoadKg > 0) {
    lines.push({ label: labels.maxLoad, value: `${formatDecimal(records.maxExternalLoadKg)} ${i18n.t("units.kg")}` });
  }
  if (records.maxEstimatedOneRepMaxKg != null && records.maxEstimatedOneRepMaxKg > 0) {
    lines.push({ label: labels.oneRepMax, value: `${formatDecimal(records.maxEstimatedOneRepMaxKg)} ${i18n.t("units.kg")}` });
  }
  if (records.maxRepetitions != null && records.maxRepetitions > 0) {
    lines.push({ label: labels.maxReps, value: `${records.maxRepetitions} ${labels.reps}` });
  }
  if (records.maxDurationSeconds != null && records.maxDurationSeconds > 0) {
    lines.push({ label: labels.maxDuration, value: formatSeconds(records.maxDurationSeconds) });
  }
  return lines;
}

/**
 * GYM-130: what the user did last time on this exercise and their records, right on the exercise
 * sheet, so they know what to aim for before starting. Nothing is shown until there is data
 * (no zero placeholders): a first-timer only sees the usual sheet.
 */
export function ExerciseHistorySummary({ exerciseId }: { exerciseId: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  const lastQuery = useQuery({
    queryKey: ["performance", "last", exerciseId],
    queryFn: () => performanceService.getLastPerformance(exerciseId),
    staleTime: 5 * 60 * 1000,
  });
  const recordsQuery = useQuery({
    queryKey: ["performance", "records", exerciseId],
    queryFn: () => performanceService.getRecords(exerciseId),
    staleTime: 5 * 60 * 1000,
  });

  const repsLabel = t("exercises.historyReps");
  const last = lastQuery.data;
  const lastSets = last ? last.sets.map((s) => formatSet(s, repsLabel)).filter((s): s is string => s != null) : [];
  const records = recordsQuery.data
    ? recordLines(recordsQuery.data, {
        maxLoad: t("exercises.recordMaxLoad"),
        oneRepMax: t("exercises.recordOneRepMax"),
        maxReps: t("exercises.recordMaxReps"),
        maxDuration: t("exercises.recordMaxDuration"),
        reps: repsLabel,
      })
    : [];

  if (lastSets.length === 0 && records.length === 0) return null;

  const lastDate = last
    ? formatDate(last.sessionStartedAt, { day: "numeric", month: "short" })
    : null;

  return (
    <Section title={t("exercises.historyTitle")}>
      {lastSets.length > 0 && (
        <View style={styles.row} testID="exercise-last-performance">
          <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
            {t("exercises.historyLastTime", { date: lastDate })}
          </Text>
          <Text style={{ color: tokens.textPrimary, ...typography.callout }}>{lastSets.join("  ·  ")}</Text>
        </View>
      )}
      {lastSets.length > 0 && records.length > 0 && <RowDivider />}
      {records.map((line, index) => (
        <View key={line.label}>
          {index > 0 && <RowDivider />}
          <View style={[styles.row, styles.recordRow]}>
            <Text style={{ color: tokens.textPrimary, ...typography.callout, flex: 1 }}>{line.label}</Text>
            <Text style={{ color: tokens.highlight, ...typography.callout, fontWeight: "600" }}>{line.value}</Text>
          </View>
        </View>
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs },
  recordRow: { flexDirection: "row", alignItems: "center" },
});
