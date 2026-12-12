import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { SwitchLoader } from "@/components/motion/SwitchLoader";
import { showAlert } from "@/utils/alert";
import { ExerciseSummary, exerciseService } from "@/services/exerciseService";
import { workoutService } from "@/services/workoutService";
import { WorkoutExample, buildWorkoutFromExample, examplesInDisplayOrder, WORKOUT_EXAMPLES } from "./workoutExamples";
import { workoutMetaLine } from "./workoutFormat";
import { exerciseDisplayName } from "@/i18n/catalogNames";

const ALL_EXAMPLE_CODES = Array.from(new Set(WORKOUT_EXAMPLES.flatMap((example) => example.exercises.map((e) => e.code))));

/**
 * "Exemples" tab of Workouts (GYM-150, Basic-Fit "Examples"): ready-made workouts added to "Mes
 * workouts" with one tap on "+". Tapping the row unfolds its exercises. Also what a brand-new
 * user lands on (GYM-149), with a heading that says where to start.
 */
export function WorkoutExamplesList({
  firstTime,
  contentPaddingBottom,
  onScroll,
  onAdded,
}: {
  /** No workout yet: the list leads with "start here" instead of the neutral intro. */
  firstTime: boolean;
  contentPaddingBottom: number;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const examples = useMemo(examplesInDisplayOrder, []);

  // One request for every example's exercises: names and thumbnails when a row unfolds, and the
  // ids needed to create the workout without a second round trip.
  const exercisesQuery = useQuery({
    queryKey: ["workout-examples-exercises"],
    queryFn: () => exerciseService.getByCodes(ALL_EXAMPLE_CODES),
    staleTime: 60 * 60 * 1000,
  });
  const byCode = useMemo(
    () => new Map((exercisesQuery.data ?? []).map((exercise) => [exercise.code, exercise])),
    [exercisesQuery.data],
  );

  return (
    <FlatList
      data={examples}
      keyExtractor={(example) => example.key}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={[styles.list, { paddingBottom: contentPaddingBottom }]}
      ListHeaderComponent={
        <View style={styles.intro}>
          {firstTime && (
            <Text style={[styles.introTitle, { color: tokens.textPrimary }]}>{t("workouts.examplesFirstTitle")}</Text>
          )}
          <Text style={{ color: tokens.textSecondary, ...typography.callout }}>
            {t(firstTime ? "workouts.examplesFirstSubtitle" : "workouts.examplesIntro")}
          </Text>
        </View>
      }
      renderItem={({ item, index }) => (
        <FadeSlideIn index={index}>
          <ExampleRow example={item} byCode={byCode} resolving={exercisesQuery.isLoading} onAdded={onAdded} />
        </FadeSlideIn>
      )}
    />
  );
}

function ExampleRow({
  example,
  byCode,
  resolving,
  onAdded,
}: {
  example: WorkoutExample;
  byCode: Map<string, ExerciseSummary>;
  resolving: boolean;
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [added, setAdded] = useState(false);
  const name = t(example.nameKey);

  const addMutation = useMutation({
    mutationFn: async () => {
      const codes = example.exercises.map((e) => e.code);
      const resolved = codes.every((code) => byCode.has(code))
        ? codes.map((code) => byCode.get(code)!)
        : await exerciseService.getByCodes(codes);
      const input = buildWorkoutFromExample(example, name, resolved);
      if (input.exercises.length === 0) throw new Error("no exercise found for this example");
      return workoutService.create(input);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workouts"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setAdded(true);
      onAdded();
    },
    onError: () => showAlert(t("workouts.exampleAddError")),
  });

  const meta = workoutMetaLine(example.exercises.length, example.estimatedDurationMinutes, t);

  return (
    <View style={[styles.card, { backgroundColor: tokens.surface }]}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${name}, ${meta}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={styles.rowText}>
          <Text style={{ color: tokens.textPrimary, ...typography.headline }} numberOfLines={1}>
            {name}
          </Text>
          <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
            {added ? t("workouts.exampleAdded") : `${t(example.focusKey)} · ${meta}`}
          </Text>
        </View>
        <Pressable
          testID={`example-add-${example.key}`}
          onPress={() => !added && !addMutation.isPending && addMutation.mutate()}
          disabled={added}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={added ? t("workouts.exampleAdded") : t("workouts.exampleAdd", { name })}
          style={[styles.addButton, { backgroundColor: added ? tokens.surfaceSecondary : tokens.accent }]}>
          {addMutation.isPending ? (
            <SwitchLoader color={tokens.onAccent} background={tokens.accent} size={18} />
          ) : (
            <Ionicons name={added ? "checkmark" : "add"} size={20} color={added ? tokens.textPrimary : tokens.onAccent} />
          )}
        </Pressable>
      </Pressable>

      {expanded && (
        <View style={[styles.exercises, { borderTopColor: tokens.separator }]}>
          {resolving && <ActivityIndicator size="small" color={tokens.textSecondary} />}
          {example.exercises.map((item) => {
            const exercise = byCode.get(item.code);
            if (!exercise) return null;
            return (
              <View key={item.code} style={styles.exerciseRow}>
                <View style={[styles.thumb, { backgroundColor: tokens.surfaceSecondary }]}>
                  {exercise.photoUrl ? (
                    <Image source={{ uri: exercise.photoUrl }} style={styles.thumbImage} resizeMode="cover" />
                  ) : (
                    <Ionicons name="barbell-outline" size={16} color={tokens.textTertiary} />
                  )}
                </View>
                <Text style={{ color: tokens.textPrimary, ...typography.callout, flex: 1 }} numberOfLines={1}>
                  {exerciseDisplayName(exercise.code, exercise.name)}
                </Text>
                <Text style={{ color: tokens.textSecondary, ...typography.caption, fontVariant: ["tabular-nums"] }}>
                  {item.sets} × {item.reps}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm },
  intro: { gap: spacing.xs, marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
  introTitle: { ...typography.title },
  card: { borderRadius: radius.lg, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 68 },
  rowText: { flex: 1, gap: 2, paddingVertical: spacing.md },
  addButton: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  exercises: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
  exerciseRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  thumb: { width: 36, height: 36, borderRadius: radius.md, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  thumbImage: { width: "100%", height: "100%" },
  pressed: { opacity: 0.7 },
});
