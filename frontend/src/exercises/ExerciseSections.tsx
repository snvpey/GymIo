import React, { useMemo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { MEDIA_BACKDROP, rowIconColor } from "@/theme/fixedColors";
import { BigCard, CardRow } from "@/components/cards/CardRow";
import { Button } from "@/components/Button";
import { RibbonLoader } from "@/components/RibbonLoader";
import { exerciseDisplayName } from "@/i18n/catalogNames";
import type { ExerciseSummary } from "@/services/exerciseService";
import { exerciseEquipment, groupExercises, MuscleGroupKey } from "./muscleGroups";
import { progressivePageSize, useProgressiveCount } from "./progressiveLoading";

/** Cards a row shows first; more come as it scrolls (GYM-207). */
export const ROW_PREVIEW_SIZE = progressivePageSize(0);

export type ExerciseGroupId = MuscleGroupKey | "OWN";

/**
 * GYM-206: the Exercises section without a filter. One horizontal row per muscle group, then the
 * user's own exercises. Touching a section title opens the group's full list. GYM-227: big cards
 * and a header with a colored icon and a short description (shared CardRow).
 */
export function ExerciseSections({
  catalog,
  own,
  onOpenGroup,
  onPressExercise,
  onCreateExercise,
}: {
  catalog: readonly ExerciseSummary[];
  own: readonly ExerciseSummary[];
  onOpenGroup: (group: ExerciseGroupId) => void;
  onPressExercise: (exercise: ExerciseSummary) => void;
  onCreateExercise: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const groups = useMemo(() => groupExercises(catalog), [catalog]);

  return (
    <View style={styles.sections}>
      {groups.map(({ group, exercises }, index) => (
        <ExerciseRow
          key={group.key}
          group={group.key}
          colorIndex={index}
          exercises={exercises}
          onOpen={() => onOpenGroup(group.key)}
          onPressExercise={onPressExercise}
        />
      ))}

      {own.length > 0 ? (
        <ExerciseRow
          group="OWN"
          colorIndex={groups.length}
          exercises={own}
          onOpen={() => onOpenGroup("OWN")}
          onPressExercise={onPressExercise}
        />
      ) : (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{t("exercises.myExercises")}</Text>
          <View style={[styles.emptyOwn, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("exercises.myExercisesEmpty")}</Text>
            <Button label={t("exercises.createExercise")} onPress={onCreateExercise} variant="secondary" />
          </View>
        </View>
      )}
    </View>
  );
}

/** Icon of each group's header (GYM-227). */
const GROUP_ICONS: Record<ExerciseGroupId, React.ComponentProps<typeof Ionicons>["name"]> = {
  CHEST: "fitness-outline",
  BACK: "barbell-outline",
  SHOULDERS: "triangle-outline",
  ARMS: "hand-left-outline",
  LEGS: "walk-outline",
  GLUTES: "footsteps-outline",
  ABS: "grid-outline",
  CARDIO: "heart-outline",
  OWN: "person-outline",
};

function ExerciseRow({
  group,
  colorIndex,
  exercises,
  onOpen,
  onPressExercise,
}: {
  group: ExerciseGroupId;
  colorIndex: number;
  exercises: readonly ExerciseSummary[];
  onOpen: () => void;
  onPressExercise: (exercise: ExerciseSummary) => void;
}) {
  const { t } = useTranslation();
  const { count, hasMore, loadMore } = useProgressiveCount(exercises.length);
  const title = group === "OWN" ? t("exercises.myExercises") : t(`exercises.muscleGroups.${group}`);

  return (
    <CardRow
      testID={`exercise-row-${group}`}
      title={title}
      description={t(`exercises.groupDescriptions.${group}`)}
      icon={GROUP_ICONS[group]}
      iconColor={rowIconColor(colorIndex)}
      countLabel={t("workouts.metaExercises", { count: exercises.length })}
      onOpen={onOpen}
      data={exercises.slice(0, count)}
      keyExtractor={(exercise) => exercise.id}
      initialNumToRender={ROW_PREVIEW_SIZE}
      renderCard={(item) => <ExerciseTile exercise={item} onPress={() => onPressExercise(item)} />}
      // GYM-207: next 10, 20, 40, 80 cards when the end of the row comes near.
      onEndReached={loadMore}
      footer={hasMore ? <ProgressiveLoader horizontal /> : undefined}
    />
  );
}

/** End-of-list indicator while more exercises are to come (GYM-207). */
export function ProgressiveLoader({ horizontal = false }: { horizontal?: boolean }) {
  return (
    <View testID="progressive-loader" style={horizontal ? styles.loaderTile : styles.loaderRow}>
      <RibbonLoader size={28} />
    </View>
  );
}

/** Big card of a row (GYM-227): the visual, the name and the equipment when the catalog tells it. */
export function ExerciseTile({ exercise, onPress }: { exercise: ExerciseSummary; onPress: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const equipment = exerciseEquipment(exercise);

  return (
    <BigCard
      title={exerciseDisplayName(exercise.code, exercise.name)}
      info={equipment ? { icon: "barbell-outline", text: t(`exercises.equipment.${equipment}`) } : null}
      onPress={onPress}
      media={
        exercise.photoUrl ? (
          <View style={[styles.tileMedia, { backgroundColor: MEDIA_BACKDROP }]}>
            <Image source={{ uri: exercise.photoUrl }} style={styles.tileImage} resizeMode="contain" />
          </View>
        ) : (
          <Ionicons name="barbell-outline" size={40} color={tokens.textTertiary} />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing.xl, marginTop: spacing.sm },
  section: { gap: spacing.sm },
  sectionTitle: { ...typography.title },
  tileMedia: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  tileImage: { width: "100%", height: "100%" },
  loaderTile: { width: 64, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  loaderRow: { alignItems: "center", paddingVertical: spacing.lg },
  emptyOwn: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
});
