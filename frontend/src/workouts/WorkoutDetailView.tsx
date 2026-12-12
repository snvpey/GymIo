import React, { useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { showAlert } from "@/utils/alert";
import { LoadingFallback } from "@/components/LoadingFallback";
import { DetailSkeleton } from "@/components/ScreenSkeletons";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Button } from "@/components/Button";
import { Section } from "@/components/Section";
import { BodyMapView, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { useBodyGestureLock } from "@/components/body3d/useBodyGestureLock";
import { exerciseService } from "@/services/exerciseService";
import { muscleService } from "@/services/muscleService";
import { WorkoutDetail } from "@/services/workoutService";
import { exerciseTargetSummary } from "./workoutFormat";
import { exerciseDisplayName, muscleDisplayName } from "@/i18n/catalogNames";

/**
 * Workout sheet before starting it (GYM-150, Basic-Fit "workout" screen): the name in large type,
 * duration and exercise count, then one row per exercise with its photo, its main muscles and its
 * targets. "Commencer" and "Modifier" stay pinned at the bottom; deleting is in the "…" menu.
 * The 3D muscle view stays under the list: it is GymIo's own, not something to lose in the copy.
 */
export function WorkoutDetailView({
  detail,
  isLoading,
  isError,
  onRetry,
  startError,
  starting,
  onBack,
  onEdit,
  onDelete,
  onStartSession,
}: {
  detail: WorkoutDetail | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  startError: string | null;
  starting: boolean;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStartSession: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [anatomyView, setAnatomyView] = useState<BodyMapView>("front");
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  // Same ["exercise", id] key as the session screen: opening the sheet warms the session's cache.
  const exerciseQueries = useQueries({
    queries: (detail?.exercises ?? []).map((exercise) => ({
      queryKey: ["exercise", exercise.exerciseId],
      queryFn: () => exerciseService.getDetail(exercise.exerciseId),
      staleTime: 10 * 60 * 1000,
    })),
  });

  const muscleNameByCode = useMemo(
    () => new Map((musclesQuery.data ?? []).map((m) => [m.code, muscleDisplayName(m.code, m.name)])),
    [musclesQuery.data],
  );
  const totalSets = detail?.exercises.reduce((sum, e) => sum + (e.targetSets ?? 0), 0) ?? 0;

  const openMenu = () => {
    if (!detail) return;
    showAlert(detail.name, undefined, [
      { text: t("workouts.edit"), onPress: onEdit },
      {
        text: t("workouts.deleteWorkout"),
        style: "destructive",
        onPress: () =>
          showAlert(t("workouts.deleteConfirmTitle"), t("workouts.deleteConfirmMessage", { name: detail.name }), [
            { text: t("workouts.cancel"), style: "cancel" },
            { text: t("workouts.delete"), style: "destructive", onPress: onDelete },
          ]),
      },
      { text: t("workouts.cancel"), style: "cancel" },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
        <Pressable
          onPress={onBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t("workouts.back")}
          style={[styles.roundButton, { backgroundColor: tokens.surface }]}>
          <Ionicons name="chevron-back" size={20} color={tokens.textPrimary} />
        </Pressable>
        {detail && (
          <Pressable
            testID="workout-detail-menu"
            onPress={openMenu}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("workouts.moreActions")}
            style={[styles.roundButton, { backgroundColor: tokens.surface }]}>
            <Ionicons name="ellipsis-horizontal" size={20} color={tokens.textPrimary} />
          </Pressable>
        )}
      </View>

      {!detail && (isLoading || isError) && (
        <LoadingFallback skeleton={<DetailSkeleton />} isError={isError} onRetry={onRetry} />
      )}

      {detail && (
        <ScrollView scrollEnabled={!bodyLocked} style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
          <FadeSlideIn index={0} style={{ gap: spacing.xl }}>
            <View style={{ gap: spacing.sm }}>
              <Text style={[styles.name, { color: tokens.textPrimary }]}>{detail.name}</Text>
              <View style={styles.metaRow}>
                {detail.estimatedDurationMinutes != null && (
                  <MetaItem icon="time-outline" label={t("workouts.metaMinutes", { count: detail.estimatedDurationMinutes })} />
                )}
                <MetaItem icon="barbell-outline" label={t("workouts.metaExercises", { count: detail.exercises.length })} />
                {totalSets > 0 && <MetaItem icon="layers-outline" label={t("workouts.metaSets", { count: totalSets })} />}
              </View>
              {detail.description && (
                <Text style={{ color: tokens.textSecondary, ...typography.callout }} numberOfLines={2}>
                  {detail.description}
                </Text>
              )}
            </View>

            <View style={{ gap: spacing.sm }}>
              {detail.exercises.map((exercise, index) => {
                const exerciseDetail = exerciseQueries[index]?.data;
                const primary = (exerciseDetail?.muscles ?? [])
                  .filter((m) => m.role === "PRIMARY")
                  .map((m) => muscleNameByCode.get(m.muscleCode) ?? m.muscleCode)
                  .slice(0, 2);
                const subtitle = [primary.join(", "), exerciseTargetSummary(exercise, t)].filter(Boolean).join(" · ");
                return (
                  <View key={`${exercise.exerciseId}-${index}`} style={[styles.exerciseRow, { backgroundColor: tokens.surface }]}>
                    <View style={[styles.thumb, { backgroundColor: tokens.surfaceSecondary }]}>
                      {exerciseDetail?.photoUrl ? (
                        <Image source={{ uri: exerciseDetail.photoUrl }} style={styles.thumbImage} resizeMode="cover" />
                      ) : (
                        <Ionicons name="barbell-outline" size={20} color={tokens.textTertiary} />
                      )}
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600" }} numberOfLines={2}>
                        {exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName)}
                      </Text>
                      <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
                        {subtitle}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            <Section title={t("workouts.targetedMuscles")} contentStyle={styles.musclesCard}>
              {musclesQuery.data && (
                <WorkoutMuscleVisualization
                  muscles={musclesQuery.data}
                  targetedMuscleCodes={detail.targetedMuscleCodes}
                  view={anatomyView}
                  onViewChange={setAnatomyView}
                  height={280}
                />
              )}
            </Section>
          </FadeSlideIn>
        </ScrollView>
      )}

      {detail && (
        <View
          style={[
            styles.bottomBar,
            { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
          ]}>
          {startError && <Text style={{ color: tokens.error, ...typography.caption }}>{startError}</Text>}
          <Button label={t("workouts.startSession")} onPress={onStartSession} loading={starting} />
          <Button label={t("workouts.edit")} onPress={onEdit} variant="secondary" />
        </View>
      )}
    </View>
  );
}

function MetaItem({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  const { tokens } = useTheme();
  return (
    <View style={styles.metaItem}>
      <Ionicons name={icon} size={15} color={tokens.textSecondary} />
      <Text style={{ color: tokens.textSecondary, ...typography.callout, fontVariant: ["tabular-nums"] }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  roundButton: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl },
  name: { fontSize: 34, fontWeight: "800", lineHeight: 41 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, rowGap: spacing.xs },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  exerciseRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, padding: spacing.sm },
  thumb: { width: 56, height: 56, borderRadius: radius.md, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  thumbImage: { width: "100%", height: "100%" },
  musclesCard: { padding: spacing.lg, gap: spacing.md },
  bottomBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
