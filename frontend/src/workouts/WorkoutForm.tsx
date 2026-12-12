import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { ScreenHeader } from "@/components/ScreenHeader";
import { DetailSkeleton } from "@/components/ScreenSkeletons";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Button } from "@/components/Button";
import { Section } from "@/components/Section";
import { useDeviceInsets } from "@/components/TopBanners";
import { BodyMapView, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { useBodyGestureLock } from "@/components/body3d/useBodyGestureLock";
import { ExerciseSummary, MeasurementProfile, MuscleTarget, exerciseService } from "@/services/exerciseService";
import { muscleService } from "@/services/muscleService";
import { CreateOrUpdateWorkoutInput, WorkoutDetail, WorkoutExerciseInput, workoutService } from "@/services/workoutService";
import { CreateExerciseForm } from "@/exercises/ExercisesScreen";
import { ExercisePicker } from "./ExercisePicker";
import { exerciseDisplayName } from "@/i18n/catalogNames";
import { SHADOW_COLOR } from "@/theme/fixedColors";

type FormExercise = WorkoutExerciseInput & {
  exerciseName: string;
  /** GYM-188: catalog code, to show the name in the app's language (absent for older drafts). */
  exerciseCode?: string | null;
  photoUrl?: string | null;
  muscles: MuscleTarget[];
  measurementProfiles: MeasurementProfile[];
};

type TargetField = "targetSets" | "targetReps" | "targetDurationSeconds" | "targetLoadKg";

// GYM-150: default targets for an exercise added to a workout (GymIo's own defaults, kept).
const DEFAULT_SETS = 3;
const DEFAULT_REPS = 10;
const DEFAULT_SECONDS = 30;

function isTimed(profiles: MeasurementProfile[]): boolean {
  return profiles.length > 0 && profiles.every((p) => p === "TIME" || p === "WEIGHTED_TIME");
}

/** Target fields for an exercise, from how it is measured. No rest field anymore (GYM-150). */
function targetFieldsFor(profiles: MeasurementProfile[]): { field: TargetField; labelKey: string; decimal?: boolean }[] {
  const timed = profiles.includes("TIME") || profiles.includes("WEIGHTED_TIME");
  const weighted = profiles.length === 0 || profiles.includes("WEIGHTED_REPS") || profiles.includes("WEIGHTED_TIME");
  return [
    { field: "targetSets", labelKey: "workouts.fieldSets" },
    timed ? { field: "targetDurationSeconds", labelKey: "workouts.fieldDuration" } : { field: "targetReps", labelKey: "workouts.fieldReps" },
    ...(weighted ? [{ field: "targetLoadKg" as const, labelKey: "workouts.fieldLoad", decimal: true }] : []),
  ];
}

function toFormExercise(exercise: ExerciseSummary): FormExercise {
  const timed = isTimed(exercise.measurementProfiles);
  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    exerciseCode: exercise.code,
    photoUrl: exercise.photoUrl,
    muscles: exercise.muscles,
    measurementProfiles: exercise.measurementProfiles,
    targetSets: DEFAULT_SETS,
    targetReps: timed ? null : DEFAULT_REPS,
    targetDurationSeconds: timed ? DEFAULT_SECONDS : null,
  };
}

/**
 * Create or edit a workout (GYM-150, Basic-Fit "create template"): the title is typed straight in
 * large type at the top, then "Ajouter des exercices" opens the search (name + body map) where
 * several exercises are ticked and added together. Each added exercise shows its targets with
 * GymIo's defaults (3 × 10). Duration and description are optional and folded away.
 */
export function WorkoutForm({
  initial,
  isLoadingInitial,
  workoutId,
  onCancel,
  onSaved,
}: {
  initial: WorkoutDetail | undefined;
  isLoadingInitial: boolean;
  workoutId: string | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [duration, setDuration] = useState(initial?.estimatedDurationMinutes?.toString() ?? "");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [exercises, setExercises] = useState<FormExercise[]>(
    initial?.exercises.map((e) => ({ ...e, exerciseName: e.exerciseName, muscles: [], measurementProfiles: [] })) ?? [],
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [anatomyView, setAnatomyView] = useState<BodyMapView>("front");
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const [error, setError] = useState<string | null>(null);
  const [creatingExercise, setCreatingExercise] = useState(false);

  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  // GYM-139: the form mounts while the workout detail may still be loading. Fill the fields once
  // the workout arrives.
  const hydratedFor = useRef<string | null>(initial ? initial.id : null);
  useEffect(() => {
    if (!initial || hydratedFor.current === initial.id) return;
    hydratedFor.current = initial.id;
    setName(initial.name ?? "");
    setDescription(initial.description ?? "");
    setDuration(initial.estimatedDurationMinutes?.toString() ?? "");
    setExercises(initial.exercises.map((e) => ({ ...e, exerciseName: e.exerciseName, muscles: [], measurementProfiles: [] })));
  }, [initial]);

  // An existing workout's exercises don't carry their muscles, profiles or photo: fetch each one.
  const initialExerciseIds = useMemo(() => initial?.exercises.map((e) => e.exerciseId) ?? [], [initial]);
  const initialDetailsQuery = useQuery({
    queryKey: ["workout-form-initial-exercise-details", initialExerciseIds],
    queryFn: () => Promise.all(initialExerciseIds.map((id) => exerciseService.getDetail(id))),
    enabled: initialExerciseIds.length > 0,
  });
  useEffect(() => {
    if (!initialDetailsQuery.data) return;
    const byId = new Map(initialDetailsQuery.data.map((d) => [d.id, d]));
    setExercises((current) =>
      current.map((e) => {
        const detail = byId.get(e.exerciseId);
        return detail && e.muscles.length === 0
          ? { ...e, muscles: detail.muscles, measurementProfiles: detail.measurementProfiles, photoUrl: detail.photoUrl }
          : e;
      }),
    );
  }, [initialDetailsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (input: CreateOrUpdateWorkoutInput) =>
      workoutId ? workoutService.update(workoutId, input) : workoutService.create(input),
    onSuccess: onSaved,
  });

  const addExercises = (added: ExerciseSummary[]) => {
    setExercises((current) => [...current, ...added.map(toFormExercise)]);
    setError(null);
  };

  const removeExercise = (index: number) => setExercises((current) => current.filter((_, i) => i !== index));

  const moveExerciseTo = (from: number, to: number) => {
    setExercises((current) => {
      if (to < 0 || to >= current.length || to === from) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const updateExerciseField = (index: number, field: TargetField, value: string) => {
    setExercises((current) => {
      const next = [...current];
      const parsed = value.trim() === "" ? null : Number(value.replace(",", "."));
      next[index] = { ...next[index], [field]: parsed };
      return next;
    });
  };

  const targetedMuscleCodes = useMemo(() => {
    const codes = new Set<string>();
    for (const exercise of exercises) {
      for (const muscle of exercise.muscles) {
        if (muscle.role === "PRIMARY") codes.add(muscle.muscleCode);
      }
    }
    return Array.from(codes);
  }, [exercises]);

  const onSubmit = () => {
    setError(null);
    if (name.trim() === "") {
      setError(t("workouts.createErrorEmptyName"));
      return;
    }
    if (exercises.length === 0) {
      setError(t("workouts.createErrorEmptyExercises"));
      return;
    }
    saveMutation.mutate({
      name: name.trim(),
      description: description.trim() === "" ? null : description.trim(),
      estimatedDurationMinutes: duration.trim() === "" ? null : Number(duration),
      exercises: exercises.map(({ exerciseName, photoUrl, muscles, measurementProfiles, ...rest }) => rest),
    });
  };

  if (isLoadingInitial) {
    return <DetailSkeleton />;
  }

  if (creatingExercise) {
    return (
      <CreateExerciseForm
        muscles={(musclesQuery.data ?? []).filter((m) => m.parentCode !== null)}
        onCancel={() => setCreatingExercise(false)}
        onCreated={(created) => {
          queryClient.invalidateQueries({ queryKey: ["exercises"] });
          addExercises([created]);
          setCreatingExercise(false);
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScreenHeader title={workoutId ? t("workouts.editTitle") : t("workouts.formTitle")} onBack={onCancel} />

      <ScrollView
        scrollEnabled={!bodyLocked}
        style={{ flex: 1 }}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled">
        <FadeSlideIn index={0} style={{ gap: spacing.xl }}>
          <View style={{ gap: spacing.xs }}>
            <TextInput
              testID="workout-name-input"
              style={[styles.titleInput, { color: tokens.textPrimary }]}
              placeholder={t("workouts.titlePlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              value={name}
              onChangeText={setName}
              accessibilityLabel={t("workouts.nameLabel")}
              returnKeyType="done"
            />
            <Pressable
              onPress={() => setDetailsOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: detailsOpen }}
              hitSlop={6}
              style={styles.detailsToggle}>
              <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("workouts.optionalDetails")}</Text>
              <Ionicons name={detailsOpen ? "chevron-up" : "chevron-down"} size={16} color={tokens.textSecondary} />
            </Pressable>
            {detailsOpen && (
              <View style={[styles.detailsCard, { backgroundColor: tokens.surface }]}>
                <View style={styles.detailsField}>
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("workouts.estimatedDurationMinutesLabel")}</Text>
                  <TextInput
                    style={[styles.detailsInput, { color: tokens.textPrimary }]}
                    placeholder={t("workouts.durationPlaceholder")}
                    placeholderTextColor={tokens.textTertiary}
                    keyboardType="number-pad"
                    value={duration}
                    onChangeText={setDuration}
                  />
                </View>
                <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
                <View style={styles.detailsField}>
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("workouts.description")}</Text>
                  <TextInput
                    style={[styles.detailsInput, styles.multiline, { color: tokens.textPrimary }]}
                    placeholder={t("workouts.descriptionPlaceholder")}
                    placeholderTextColor={tokens.textTertiary}
                    value={description}
                    onChangeText={setDescription}
                    multiline
                  />
                </View>
              </View>
            )}
          </View>

          <View style={{ gap: spacing.sm }}>
            {exercises.map((exercise, index) => (
              <ExerciseRow
                key={`${exercise.exerciseId}-${index}`}
                exercise={exercise}
                index={index}
                exercisesCount={exercises.length}
                onMoveTo={moveExerciseTo}
                onRemove={() => removeExercise(index)}
                onUpdateField={updateExerciseField}
              />
            ))}
            <Pressable
              testID="workout-add-exercises"
              onPress={() => setPickerOpen(true)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.addExercises, { borderColor: tokens.separator }, pressed && styles.pressed]}>
              <Ionicons name="add" size={20} color={tokens.textPrimary} />
              <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("workouts.addExercisesCta")}</Text>
            </Pressable>
          </View>

          {exercises.length > 0 && (
            <Section title={t("workouts.targetedMuscles")} contentStyle={styles.musclesCard}>
              {musclesQuery.data && (
                <WorkoutMuscleVisualization
                  muscles={musclesQuery.data}
                  targetedMuscleCodes={targetedMuscleCodes}
                  view={anatomyView}
                  onViewChange={setAnatomyView}
                />
              )}
            </Section>
          )}
        </FadeSlideIn>
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
        ]}>
        {(error || saveMutation.isError) && (
          <Text style={{ color: tokens.error, ...typography.caption }}>{error ?? t("workouts.saveError")}</Text>
        )}
        <View style={styles.bottomRow}>
          <Button label={t("workouts.cancel")} onPress={onCancel} variant="secondary" style={styles.cancelButton} />
          <Button label={t("workouts.saveWorkoutCta")} onPress={onSubmit} loading={saveMutation.isPending} style={styles.grow} />
        </View>
      </View>

      <ExercisePickerModal
        visible={pickerOpen}
        alreadyAddedIds={new Set(exercises.map((e) => e.exerciseId))}
        onClose={() => setPickerOpen(false)}
        onConfirm={(picked) => {
          addExercises(picked);
          setPickerOpen(false);
        }}
        onCreateCustom={() => {
          setPickerOpen(false);
          setCreatingExercise(true);
        }}
      />
    </View>
  );
}

/**
 * Full-screen exercise search with multi-select (Basic-Fit "Add exercises"): tick several
 * exercises, then "Ajouter N exercices" adds them in the order they were ticked. Keeps GymIo's
 * body map filter (ExercisePicker).
 */
function ExercisePickerModal({
  visible,
  alreadyAddedIds,
  onClose,
  onConfirm,
  onCreateCustom,
}: {
  visible: boolean;
  alreadyAddedIds: ReadonlySet<string>;
  onClose: () => void;
  onConfirm: (picked: ExerciseSummary[]) => void;
  onCreateCustom: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const deviceInsets = useDeviceInsets();
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<ExerciseSummary[]>([]);
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll, enabled: visible });

  useEffect(() => {
    if (visible) setPicked([]);
  }, [visible]);

  const shownAsAdded = useMemo(
    () => new Set([...alreadyAddedIds, ...picked.map((e) => e.id)]),
    [alreadyAddedIds, picked],
  );

  const toggle = (exercise: ExerciseSummary) => {
    if (alreadyAddedIds.has(exercise.id)) return;
    setPicked((current) =>
      current.some((e) => e.id === exercise.id) ? current.filter((e) => e.id !== exercise.id) : [...current, exercise],
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: deviceInsets.top }}>
        <View style={[styles.modalHeader, { borderBottomColor: tokens.separator }]}>
          <Text style={{ color: tokens.textPrimary, ...typography.title }}>{t("workouts.addExercisesCta")}</Text>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            style={[styles.closeButton, { backgroundColor: tokens.surfaceSecondary }]}>
            <Ionicons name="close" size={18} color={tokens.textPrimary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled">
          <ExercisePicker
            muscles={musclesQuery.data ?? []}
            addedExerciseIds={shownAsAdded}
            onAdd={toggle}
            onCreateCustom={onCreateCustom}
          />
        </ScrollView>
        <View
          style={[
            styles.bottomBar,
            { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
          ]}>
          <Button
            testID="workout-picker-confirm"
            label={picked.length > 0 ? t("workouts.addPickedExercises", { count: picked.length }) : t("workouts.pickExercisesHint")}
            onPress={() => onConfirm(picked)}
            disabled={picked.length === 0}
          />
        </View>
      </View>
    </Modal>
  );
}

const EXERCISE_ROW_ESTIMATED_HEIGHT = 120;

/**
 * One exercise of the workout: photo, name, targets, and a hold-to-reorder handle (PanResponder:
 * no gesture-handler or reanimated in this project). Releasing converts the drag distance into a
 * whole number of position swaps.
 */
function ExerciseRow({
  exercise,
  index,
  exercisesCount,
  onMoveTo,
  onRemove,
  onUpdateField,
}: {
  exercise: FormExercise;
  index: number;
  exercisesCount: number;
  onMoveTo: (from: number, to: number) => void;
  onRemove: () => void;
  onUpdateField: (index: number, field: TargetField, value: string) => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const translateY = useRef(new Animated.Value(0)).current;
  const rowHeightRef = useRef(EXERCISE_ROW_ESTIMATED_HEIGHT);
  const [dragging, setDragging] = useState(false);
  const indexRef = useRef(index);
  indexRef.current = index;
  const countRef = useRef(exercisesCount);
  countRef.current = exercisesCount;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 4,
      onPanResponderGrant: () => {
        setDragging(true);
        translateY.setValue(0);
      },
      onPanResponderMove: Animated.event([null, { dy: translateY }], { useNativeDriver: false }),
      onPanResponderRelease: (_, gesture) => {
        const steps = Math.round(gesture.dy / rowHeightRef.current);
        setDragging(false);
        translateY.setValue(0);
        if (steps !== 0) {
          const target = Math.min(Math.max(indexRef.current + steps, 0), countRef.current - 1);
          onMoveTo(indexRef.current, target);
        }
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        translateY.setValue(0);
      },
    }),
  ).current;

  const fields = targetFieldsFor(exercise.measurementProfiles);

  return (
    <Animated.View
      onLayout={(e) => {
        rowHeightRef.current = e.nativeEvent.layout.height || EXERCISE_ROW_ESTIMATED_HEIGHT;
      }}
      style={[styles.exerciseRow, { backgroundColor: tokens.surface, transform: [{ translateY }] }, dragging && styles.dragging]}>
      <View style={styles.exerciseTop}>
        <View {...panResponder.panHandlers} style={styles.grip} accessibilityLabel={t("workouts.reorderHandle")}>
          <Ionicons name="reorder-three-outline" size={22} color={tokens.textTertiary} />
        </View>
        <View style={[styles.thumb, { backgroundColor: tokens.surfaceSecondary }]}>
          {exercise.photoUrl ? (
            <Animated.Image source={{ uri: exercise.photoUrl }} style={styles.thumbImage} resizeMode="cover" />
          ) : (
            <Ionicons name="barbell-outline" size={16} color={tokens.textTertiary} />
          )}
        </View>
        <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600", flex: 1 }} numberOfLines={2}>
          {exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName)}
        </Text>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t("workouts.removeExercise", { name: exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName) })}
          style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
          <Ionicons name="trash-outline" size={18} color={tokens.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.fieldsRow}>
        {fields.map(({ field, labelKey, decimal }) => (
          <View key={field} style={styles.fieldCell}>
            <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]} numberOfLines={1}>
              {t(labelKey)}
            </Text>
            <TextInput
              style={[styles.fieldInput, { backgroundColor: tokens.surfaceSecondary, color: tokens.textPrimary }]}
              placeholder="-"
              placeholderTextColor={tokens.textTertiary}
              keyboardType={decimal ? "decimal-pad" : "number-pad"}
              value={exercise[field]?.toString() ?? ""}
              onChangeText={(v) => onUpdateField(index, field, v)}
              accessibilityLabel={`${t(labelKey)} ${exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName)}`}
            />
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  titleInput: { fontSize: 34, fontWeight: "800", paddingVertical: spacing.xs, minHeight: 48 },
  detailsToggle: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", minHeight: 32 },
  detailsCard: { borderRadius: radius.lg, overflow: "hidden", marginTop: spacing.xs },
  detailsField: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 4 },
  detailsInput: { ...typography.body, padding: 0, minHeight: 24 },
  multiline: { minHeight: 56, textAlignVertical: "top" },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg },
  addExercises: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: 56,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  musclesCard: { padding: spacing.lg, gap: spacing.md },
  bottomBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  bottomRow: { flexDirection: "row", gap: spacing.md },
  cancelButton: { width: 112 },
  grow: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeButton: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  modalScroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  exerciseRow: { borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.md, gap: spacing.sm },
  exerciseTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  grip: { width: 28, height: 44, alignItems: "center", justifyContent: "center" },
  thumb: { width: 40, height: 40, borderRadius: radius.md, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  thumbImage: { width: "100%", height: "100%" },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -spacing.sm },
  fieldsRow: { flexDirection: "row", gap: spacing.sm },
  fieldCell: { flex: 1, minWidth: 0, gap: 4 },
  fieldLabel: { fontSize: 12, fontWeight: "500" },
  fieldInput: { height: 40, borderRadius: radius.md, textAlign: "center", fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"], paddingHorizontal: 4, minWidth: 0 },
  dragging: { elevation: 6, shadowColor: SHADOW_COLOR, shadowOpacity: 0.3, shadowRadius: 8, zIndex: 10 },
  pressed: { opacity: 0.7 },
});
