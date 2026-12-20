import React, { useMemo } from "react";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { MEDIA_BACKDROP } from "@/theme/fixedColors";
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
 * user's own exercises. Touching a section title opens the group's full list.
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
      {groups.map(({ group, exercises }) => (
        <ExerciseRow
          key={group.key}
          title={t(`exercises.muscleGroups.${group.key}`)}
          exercises={exercises}
          onOpen={() => onOpenGroup(group.key)}
          onPressExercise={onPressExercise}
        />
      ))}

      {own.length > 0 ? (
        <ExerciseRow title={t("exercises.myExercises")} exercises={own} onOpen={() => onOpenGroup("OWN")} onPressExercise={onPressExercise} />
      ) : (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{t("exercises.myExercises")}</Text>
          <View style={[styles.emptyOwn, { backgroundColor: tokens.surface }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("exercises.myExercisesEmpty")}</Text>
            <Button label={t("exercises.createExercise")} onPress={onCreateExercise} />
          </View>
        </View>
      )}
    </View>
  );
}

function ExerciseRow({
  title,
  exercises,
  onOpen,
  onPressExercise,
}: {
  title: string;
  exercises: readonly ExerciseSummary[];
  onOpen: () => void;
  onPressExercise: (exercise: ExerciseSummary) => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const { count, hasMore, loadMore } = useProgressiveCount(exercises.length);

  return (
    <View style={styles.section}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityHint={t("exercises.openGroupHint")}
        hitSlop={8}
        style={({ pressed }) => [styles.sectionHeader, pressed && styles.pressed]}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{title}</Text>
        <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
      </Pressable>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.row}
        contentContainerStyle={styles.rowContent}
        data={exercises.slice(0, count)}
        keyExtractor={(exercise) => exercise.id}
        initialNumToRender={ROW_PREVIEW_SIZE}
        renderItem={({ item }) => <ExerciseTile exercise={item} onPress={() => onPressExercise(item)} />}
        // GYM-207: next 10, 20, 40, 80 cards when the end of the row comes near.
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={hasMore ? <ProgressiveLoader horizontal /> : undefined}
      />
    </View>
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

/** Card of a row: the visual, the name and the equipment when the catalog tells it. */
export function ExerciseTile({ exercise, onPress }: { exercise: ExerciseSummary; onPress: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const equipment = exerciseEquipment(exercise);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.tile, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
      {exercise.photoUrl ? (
        <View style={[styles.tileMedia, { backgroundColor: MEDIA_BACKDROP }]}>
          <Image source={{ uri: exercise.photoUrl }} style={styles.tileImage} resizeMode="contain" />
        </View>
      ) : (
        <View style={[styles.tileMedia, styles.tilePlaceholder, { backgroundColor: tokens.surfaceSecondary }]}>
          <Ionicons name="barbell-outline" size={28} color={tokens.textTertiary} />
        </View>
      )}
      <View style={styles.tileText}>
        <Text numberOfLines={2} style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }}>
          {exerciseDisplayName(exercise.code, exercise.name)}
        </Text>
        {equipment && (
          <Text numberOfLines={1} style={{ color: tokens.textSecondary, ...typography.caption }}>
            {t(`exercises.equipment.${equipment}`)}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const TILE_WIDTH = 148;

const styles = StyleSheet.create({
  sections: { gap: spacing.xl, marginTop: spacing.sm },
  section: { gap: spacing.sm },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "flex-start" },
  sectionTitle: { ...typography.headline, fontWeight: "600" },
  // The row bleeds to the screen edges (the list has a horizontal padding) so cards scroll under it.
  row: { marginHorizontal: -spacing.lg },
  rowContent: { paddingHorizontal: spacing.lg, gap: spacing.md },
  tile: { width: TILE_WIDTH, borderRadius: radius.lg, overflow: "hidden" },
  tileMedia: { width: TILE_WIDTH, height: TILE_WIDTH, alignItems: "center", justifyContent: "center" },
  tileImage: { width: "100%", height: "100%" },
  tilePlaceholder: { alignItems: "center", justifyContent: "center" },
  tileText: { padding: spacing.sm, gap: 2, minHeight: 64 },
  loaderTile: { width: 64, height: TILE_WIDTH, alignItems: "center", justifyContent: "center" },
  loaderRow: { alignItems: "center", paddingVertical: spacing.lg },
  emptyOwn: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  pressed: { opacity: 0.7 },
});
