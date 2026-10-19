import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { Card } from "@/components/Card";
import { TagRow } from "@/components/TagRow";
import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton, useHeaderScrollVisibility } from "@/components/ProfileHeaderButton";
import { Button, IconButton } from "@/components/Button";
import { ScreenHeader } from "@/components/ScreenHeader";
import { BodyMapView, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { ExerciseSummary, MeasurementProfile, MuscleTarget, exerciseService } from "@/services/exerciseService";
import { sessionService } from "@/services/sessionService";
import { muscleService } from "@/services/muscleService";
import { ApiError } from "@/services/apiClient";
import { SessionScreen } from "@/sessions/SessionScreen";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { WorkoutBuilderScreen } from "./WorkoutBuilderScreen";
import {
  CreateOrUpdateWorkoutInput,
  WorkoutDetail,
  WorkoutExerciseInput,
  WorkoutSummary,
  workoutService,
} from "@/services/workoutService";

export function WorkoutsScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  // Called unconditionally, before the early returns below, so the hook order stays stable
  // across every mode (Rules of Hooks) — only the "list" render actually uses the value.
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<any>();
  // Same "called unconditionally before the early returns" reasoning as insets above.
  const { onScroll: onHeaderScroll, hideProgress } = useHeaderScrollVisibility();
  const [mode, setMode] = useState<"list" | "detail" | "edit" | "session" | "builder">("list");
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  // Visual + haptic confirmation that a session actually just started ("je démarre le workout je
  // veux une animation ... suivi de vibration") - only ever set from startSessionMutation's own
  // onSuccess (a genuinely fresh start), never from resumeSession's other callers (returning to
  // an already-running session via the banner, or the already-in-progress fallback in onError).
  const [startAnimationVisible, setStartAnimationVisible] = useState(false);

  // The floating pill nav only fits the browsing list — every other mode (detail, edit, a live
  // session, the builder) has its own full-width bottom bar or needs the space, so hide it there.
  // Also disable the swipe-between-tabs gesture outside "list" mode - otherwise a stray
  // horizontal swipe while editing/mid-session could throw the user onto another tab and
  // lose their place.
  useEffect(() => {
    navigation.setOptions({
      tabBarStyle: mode === "list" ? undefined : { display: "none" },
      swipeEnabled: mode === "list",
    });
  }, [mode, navigation]);

  // Tapping the WorkoutInProgressBanner elsewhere in the app navigates here with this param
  // (see navigationRef.ts) since this screen owns "session" mode as local state rather than a
  // nested navigator route - consume it once, then clear it so it doesn't re-trigger.
  useEffect(() => {
    const openSessionId = route.params?.openSessionId as string | undefined;
    if (openSessionId) {
      setActiveSessionId(openSessionId);
      setMode("session");
      navigation.setParams({ openSessionId: undefined } as never);
    }
  }, [route.params, navigation]);

  // The banner needs to know when the session screen itself is on top (to stay hidden then) -
  // this is the only place that knows, since "session" is local mode here.
  useEffect(() => {
    useActiveSessionStore.getState().setViewing(mode === "session");
  }, [mode]);

  const workoutsQuery = useQuery({ queryKey: ["workouts"], queryFn: workoutService.list });
  const detailQuery = useQuery({
    queryKey: ["workout", selectedWorkoutId],
    queryFn: () => workoutService.getDetail(selectedWorkoutId as string),
    enabled: !!selectedWorkoutId && (mode === "detail" || mode === "edit"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => workoutService.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workouts"] });
      setMode("list");
    },
  });

  const resumeSession = (session: { id: string; workoutName: string; startedAt: string }) => {
    setActiveSessionId(session.id);
    setMode("session");
    useActiveSessionStore.getState().start(session.id, session.workoutName, session.startedAt);
  };

  const startSessionMutation = useMutation({
    mutationFn: (workoutId: string) => sessionService.start(workoutId),
    onSuccess: (session) => {
      setStartAnimationVisible(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      resumeSession(session);
    },
    onError: async (e) => {
      const alreadyInProgress = e instanceof ApiError && e.problem.errorCode === "session.already-in-progress";

      if (alreadyInProgress) {
        // The backend already has a session running (started earlier, or from another device) -
        // resume straight into it instead of dead-ending on an error, since from the user's point
        // of view tapping "start" should always land them in a workout. Without this, starting a
        // workout while an old/stuck session was already IN_PROGRESS looked like it "did nothing"
        // (the error was silently dropped when triggered from the list, see below).
        const current = await sessionService.getCurrent().catch(() => undefined);
        if (current) {
          resumeSession(current);
          return;
        }
      }

      const message = alreadyInProgress ? t("workouts.startErrorAlreadyInProgress") : t("common.error");
      setStartError(message);
      // startError above is only ever rendered inside WorkoutDetailView. A start triggered
      // directly from a WorkoutListCard (list mode) had no visible feedback at all on failure -
      // exactly the "j'ai l'impression que ça ne fait rien" symptom - so also always surface an
      // Alert, which is visible regardless of which mode triggered the start.
      showAlert(t("common.error"), message);
    },
  });

  const invalidateAndReturn = () => {
    queryClient.invalidateQueries({ queryKey: ["workouts"] });
    if (selectedWorkoutId) queryClient.invalidateQueries({ queryKey: ["workout", selectedWorkoutId] });
    setMode("list");
    setSelectedWorkoutId(null);
  };

  const returnToList = () => {
    setMode("list");
    setActiveSessionId(null);
  };

  // Session actually ended (completed or cancelled) - unlike a plain "back" tap, the banner
  // should disappear too since there's no session left to return to.
  const finishSessionAndReturn = () => {
    useActiveSessionStore.getState().clear();
    returnToList();
  };

  const editWorkoutFromList = (id: string) => {
    setSelectedWorkoutId(id);
    setMode("edit");
  };

  if (mode === "session" && activeSessionId) {
    return (
      <View style={{ flex: 1 }}>
        <SessionScreen
          sessionId={activeSessionId}
          onBack={returnToList}
          onComplete={finishSessionAndReturn}
          onCancel={finishSessionAndReturn}
        />
        <SuccessOverlay
          visible={startAnimationVisible}
          icon="play"
          color={tokens.accent}
          onDone={() => setStartAnimationVisible(false)}
        />
      </View>
    );
  }

  if (mode === "builder") {
    return <WorkoutBuilderScreen onBack={() => setMode("list")} onCreated={invalidateAndReturn} />;
  }

  if (mode === "edit") {
    return (
      <WorkoutForm
        initial={selectedWorkoutId ? detailQuery.data : undefined}
        isLoadingInitial={!!selectedWorkoutId && detailQuery.isLoading}
        onCancel={() => setMode(selectedWorkoutId ? "detail" : "list")}
        onSaved={invalidateAndReturn}
        workoutId={selectedWorkoutId}
      />
    );
  }

  if (mode === "detail" && selectedWorkoutId) {
    return (
      <WorkoutDetailView
        detail={detailQuery.data}
        isLoading={detailQuery.isLoading}
        startError={startError}
        onBack={() => {
          setMode("list");
          setSelectedWorkoutId(null);
        }}
        onEdit={() => setMode("edit")}
        onDelete={() => deleteMutation.mutate(selectedWorkoutId)}
        onStartSession={() => {
          setStartError(null);
          startSessionMutation.mutate(selectedWorkoutId);
        }}
      />
    );
  }

  const startWorkout = () => {
    setSelectedWorkoutId(null);
    setMode("edit");
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <View
        style={[
          styles.listHeader,
          { backgroundColor: tokens.surface, borderBottomColor: tokens.separator, paddingTop: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE },
        ]}>
        <View style={styles.listHeaderTop}>
          <Text style={{ color: tokens.textPrimary, ...typography.largeTitle }}>{t("tabs.workouts")}</Text>
          <Pressable
            onPress={startWorkout}
            hitSlop={8}
            style={({ pressed }) => [
              styles.listHeaderAddButton,
              { backgroundColor: tokens.surfaceSecondary },
              pressed && styles.pressed,
            ]}>
            <Ionicons name="add" size={20} color={tokens.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.listHeaderActions}>
          <Pressable
            onPress={startWorkout}
            style={({ pressed }) => [styles.headerActionButton, { backgroundColor: tokens.surfaceSecondary }, pressed && styles.pressed]}>
            <Ionicons name="add" size={16} color={tokens.textPrimary} />
            <Text style={{ color: tokens.textPrimary, fontSize: 13 }}>{t("workouts.headerAdd")}</Text>
          </Pressable>
          <Pressable
            onPress={() => setMode("builder")}
            style={({ pressed }) => [styles.headerActionButton, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
            <Ionicons name="shuffle" size={16} color={tokens.onAccent} />
            <Text style={{ color: tokens.onAccent, fontSize: 13 }}>{t("workouts.headerGenerate")}</Text>
          </Pressable>
        </View>
      </View>

      {workoutsQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {workoutsQuery.data && workoutsQuery.data.content.length === 0 && (
        <EmptyState icon="barbell-outline" message={t("workouts.noWorkoutsYet")} />
      )}

      <FlatList
        data={workoutsQuery.data?.content ?? []}
        keyExtractor={(item) => item.id}
        onScroll={onHeaderScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE }]}
        renderItem={({ item, index }: { item: WorkoutSummary; index: number }) => (
          <FadeSlideIn index={index}>
            <WorkoutListCard
              workout={item}
              onPress={() => {
                setSelectedWorkoutId(item.id);
                setMode("detail");
              }}
              onEdit={() => editWorkoutFromList(item.id)}
              onStart={() => {
                setStartError(null);
                startSessionMutation.mutate(item.id);
              }}
            />
          </FadeSlideIn>
        )}
      />

      {/* Rendered last so it paints above the header and list content instead of relying only on
          zIndex, which some RN/platform combinations don't honor against later siblings. */}
      <ProfileHeaderButton hideProgress={hideProgress} />
    </View>
  );
}

function WorkoutListCard({
  workout,
  onPress,
  onEdit,
  onStart,
}: {
  workout: WorkoutSummary;
  onPress: () => void;
  onEdit: () => void;
  onStart: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && styles.pressed]}>
      <View style={[styles.workoutCard, { backgroundColor: tokens.surface }]}>
        <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{workout.name}</Text>

        {workout.targetedMuscleNames.length > 0 && (
          <View style={styles.tagRow}>
            {workout.targetedMuscleNames.map((muscleName) => (
              <View key={muscleName} style={[styles.tag, { backgroundColor: tokens.surfaceSecondary }]}>
                <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{muscleName}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.metaRow}>
          {workout.estimatedDurationMinutes != null && (
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={16} color={tokens.textSecondary} />
              <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{workout.estimatedDurationMinutes} min</Text>
            </View>
          )}
          <View style={styles.metaItem}>
            <Ionicons name="reorder-three-outline" size={16} color={tokens.textSecondary} />
            <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>
              {workout.exerciseCount} {t("workouts.exercises").toLowerCase()}
            </Text>
          </View>
        </View>

        <View style={styles.cardActions}>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            style={({ pressed }) => [
              styles.cardActionButton,
              { backgroundColor: tokens.surfaceSecondary },
              pressed && styles.pressed,
            ]}>
            <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("workouts.edit")}</Text>
          </Pressable>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onStart();
            }}
            style={({ pressed }) => [
              styles.cardActionButton,
              { backgroundColor: tokens.accent },
              pressed && styles.pressed,
            ]}>
            <Text style={{ color: tokens.onAccent, fontSize: 15, fontWeight: "500" }}>{t("workouts.startSession")}</Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function WorkoutDetailView({
  detail,
  isLoading,
  startError,
  onBack,
  onEdit,
  onDelete,
  onStartSession,
}: {
  detail: WorkoutDetail | undefined;
  isLoading: boolean;
  startError: string | null;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStartSession: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [anatomyView, setAnatomyView] = useState<BodyMapView>("front");
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScreenHeader
        title={t("workouts.detailTitle")}
        onBack={onBack}
        actionLabel={detail ? t("workouts.edit") : undefined}
        onAction={detail ? onEdit : undefined}
      />

      {isLoading && <LoadingState message={t("common.loading")} />}

      {detail && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md }}>
          <FadeSlideIn index={0} style={{ gap: spacing.md }}>
            <View style={styles.detailNameRow}>
              <Text style={[styles.detailName, { color: tokens.textPrimary }]}>{detail.name}</Text>
              <Pressable
                onPress={onEdit}
                style={[styles.editPill, { backgroundColor: tokens.surfaceSecondary }]}
                hitSlop={8}>
                <Ionicons name="pencil" size={16} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <View style={[styles.detailCard, { backgroundColor: tokens.surface }]}>
              <View style={styles.detailCardHeading}>
                <Ionicons name="pulse-outline" size={24} color={tokens.textPrimary} />
                <Text style={[styles.detailCardTitle, { color: tokens.textPrimary }]}>{t("workouts.targetedMuscles")}</Text>
                <Pressable
                  onPress={onEdit}
                  style={[styles.editPill, { backgroundColor: tokens.surfaceSecondary }]}
                  hitSlop={8}>
                  <Ionicons name="pencil" size={16} color={tokens.textPrimary} />
                </Pressable>
              </View>
              {musclesQuery.data && (
                <WorkoutMuscleVisualization
                  muscles={musclesQuery.data}
                  targetedMuscleCodes={detail.targetedMuscleCodes}
                  view={anatomyView}
                  onViewChange={setAnatomyView}
                />
              )}
              <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("workouts.muscleMapReadOnlyHint")}</Text>
            </View>

            <View style={[styles.detailCard, { backgroundColor: tokens.surface }]}>
              <DetailRow
                icon="time-outline"
                label={t("workouts.estimatedDurationLabel")}
                value={detail.estimatedDurationMinutes != null ? `${detail.estimatedDurationMinutes} min` : "—"}
                onEdit={onEdit}
              />
              <View style={[styles.divider, { backgroundColor: tokens.separator, marginVertical: spacing.md }]} />
              <DetailRow
                icon="reorder-three-outline"
                label={t("workouts.programLabel")}
                value={`${detail.exercises.length} ${t("workouts.exercises").toLowerCase()}`}
                onEdit={onEdit}
              />
            </View>

            {/* Not part of the Figma mockup, which only summarizes the exercise count above —
                kept as its own card so people can still see which exercises make up the workout
                without leaving this screen. */}
            <View style={[styles.detailCard, { backgroundColor: tokens.surface }]}>
              <Text style={[styles.detailCardTitle, { color: tokens.textPrimary }]}>{t("workouts.exercises")}</Text>
              {detail.exercises.map((exercise, index) => (
                <View key={exercise.exerciseId}>
                  {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
                  <Text style={{ color: tokens.textPrimary, paddingVertical: spacing.xs }}>
                    {index + 1}. {exercise.exerciseName}
                    {exercise.targetSets ? ` — ${exercise.targetSets}×${exercise.targetReps ?? "?"}` : ""}
                  </Text>
                </View>
              ))}
            </View>

            {detail.description && (
              <View style={[styles.detailCard, { backgroundColor: tokens.surface }]}>
                <View style={styles.detailCardHeadingSimple}>
                  <Text style={[styles.detailCardTitle, { color: tokens.textPrimary }]}>{t("workouts.description")}</Text>
                  <Pressable
                    onPress={onEdit}
                    style={[styles.editPill, { backgroundColor: tokens.surfaceSecondary }]}
                    hitSlop={8}>
                    <Ionicons name="pencil" size={16} color={tokens.textPrimary} />
                  </Pressable>
                </View>
                <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{detail.description}</Text>
              </View>
            )}

            {startError && <Text style={{ color: tokens.error }}>{startError}</Text>}

            {/* Deleting a workout isn't in the Figma mockup either — kept as an understated link
                rather than dropped, so the action stays reachable. */}
            <Pressable onPress={onDelete} style={styles.deleteLink} hitSlop={8}>
              <Text style={{ color: tokens.error, ...typography.callout }}>{t("workouts.delete")}</Text>
            </Pressable>
          </FadeSlideIn>
        </ScrollView>
      )}

      {detail && (
        <View
          style={[
            styles.detailCtaBar,
            { backgroundColor: tokens.groupedBackground, paddingBottom: insets.bottom + spacing.md },
          ]}>
          <Button label={t("workouts.startWorkoutCta")} onPress={onStartSession} />
        </View>
      )}
    </View>
  );
}

function DetailRow({
  icon,
  label,
  value,
  onEdit,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  onEdit: () => void;
}) {
  const { tokens } = useTheme();
  return (
    <View style={styles.detailRow}>
      <View style={[styles.detailRowIcon, { backgroundColor: tokens.surfaceSecondary }]}>
        <Ionicons name={icon} size={18} color={tokens.textPrimary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{label}</Text>
        <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{value}</Text>
      </View>
      <Pressable onPress={onEdit} style={[styles.editPill, { backgroundColor: tokens.surface }]} hitSlop={8}>
        <Ionicons name="pencil" size={16} color={tokens.textPrimary} />
      </Pressable>
    </View>
  );
}

type FormExercise = WorkoutExerciseInput & {
  exerciseName: string;
  muscles: MuscleTarget[];
  measurementProfiles: MeasurementProfile[];
};

function measurementProfileKey(profiles: MeasurementProfile[]): string {
  if (profiles.includes("WEIGHTED_REPS")) return "workouts.measurementProfileWeightedReps";
  if (profiles.includes("WEIGHTED_TIME")) return "workouts.measurementProfileWeightedTime";
  if (profiles.includes("TIME")) return "workouts.measurementProfileTime";
  if (profiles.includes("BODYWEIGHT_REPS")) return "workouts.measurementProfileBodyweightReps";
  return "workouts.measurementProfileWeightedReps";
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  const { tokens } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{label}</Text>
      <View style={[styles.fieldBox, { backgroundColor: tokens.surface, borderColor: tokens.surfaceSecondary }]}>
        {children}
      </View>
    </View>
  );
}

const EXERCISE_ROW_ESTIMATED_HEIGHT = 90;

/**
 * One row of the "Liste des exercices" section (Figma "Exercice sélectionné", 67:270 etc.) - name,
 * a live "N séries · <profil>" caption, and the per-exercise set/rep/rest inputs that already
 * existed here (not in the Figma mockup, but removing them would regress the ability to configure
 * a workout's targets - kept underneath the Figma-matched header row instead of dropped).
 *
 * The leading handle is a real hold-to-reorder drag (Figma's own help text says "Maintenez la
 * poignée pour réordonner"), built on PanResponder + Animated since this project has neither
 * react-native-gesture-handler nor reanimated installed (see RootNavigator/tab-swipe notes). It
 * doesn't reflow the other rows live - dragging just moves this row, and on release the total
 * vertical distance is converted into a whole number of position swaps against this row's own
 * measured height.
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
  onUpdateField: (index: number, field: keyof WorkoutExerciseInput, value: string) => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const translateY = useRef(new Animated.Value(0)).current;
  const rowHeightRef = useRef(EXERCISE_ROW_ESTIMATED_HEIGHT);
  const [dragging, setDragging] = useState(false);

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
          const target = Math.min(Math.max(index + steps, 0), exercisesCount - 1);
          onMoveTo(index, target);
        }
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        translateY.setValue(0);
      },
    }),
  ).current;

  return (
    <Animated.View
      onLayout={(e) => {
        rowHeightRef.current = e.nativeEvent.layout.height || EXERCISE_ROW_ESTIMATED_HEIGHT;
      }}
      style={[styles.exerciseRow, { backgroundColor: tokens.surface, transform: [{ translateY }] }, dragging && styles.exerciseRowDragging]}>
      <View style={styles.exerciseRowTop}>
        <View {...panResponder.panHandlers} hitSlop={8} style={styles.gripHandle}>
          <Ionicons name="reorder-two-outline" size={20} color={tokens.textSecondary} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{exercise.exerciseName}</Text>
          <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
            {exercise.targetSets ? t("workouts.exerciseSetsCount", { count: exercise.targetSets }) : t("workouts.targetSets")}
            {exercise.measurementProfiles.length > 0 ? ` · ${t(measurementProfileKey(exercise.measurementProfiles))}` : ""}
          </Text>
        </View>
        <Pressable onPress={onRemove} hitSlop={8}>
          <Ionicons name="trash-outline" size={18} color={tokens.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.exerciseFieldsRow}>
        <TextInput
          style={[styles.smallInput, { borderColor: tokens.separator, color: tokens.textPrimary }]}
          placeholder={t("workouts.targetSets")}
          placeholderTextColor={tokens.textTertiary}
          keyboardType="number-pad"
          value={exercise.targetSets?.toString() ?? ""}
          onChangeText={(v) => onUpdateField(index, "targetSets", v)}
        />
        <TextInput
          style={[styles.smallInput, { borderColor: tokens.separator, color: tokens.textPrimary }]}
          placeholder={t("workouts.targetReps")}
          placeholderTextColor={tokens.textTertiary}
          keyboardType="number-pad"
          value={exercise.targetReps?.toString() ?? ""}
          onChangeText={(v) => onUpdateField(index, "targetReps", v)}
        />
        <TextInput
          style={[styles.smallInput, { borderColor: tokens.separator, color: tokens.textPrimary }]}
          placeholder={t("workouts.restSeconds")}
          placeholderTextColor={tokens.textTertiary}
          keyboardType="number-pad"
          value={exercise.restSeconds?.toString() ?? ""}
          onChangeText={(v) => onUpdateField(index, "restSeconds", v)}
        />
      </View>
    </Animated.View>
  );
}

function WorkoutForm({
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

  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [duration, setDuration] = useState(initial?.estimatedDurationMinutes?.toString() ?? "");
  const [exercises, setExercises] = useState<FormExercise[]>(
    initial?.exercises.map((e) => ({ ...e, exerciseName: e.exerciseName, muscles: [], measurementProfiles: [] })) ?? [],
  );
  const [anatomyView, setAnatomyView] = useState<BodyMapView>("front");
  const [searchText, setSearchText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const searchQuery = useQuery({
    queryKey: ["exercises-picker", searchText],
    queryFn: () => exerciseService.search({ q: searchText || null }),
    enabled: searchText.length > 0,
  });

  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  // When editing an existing workout, `initial.exercises` (from WorkoutDetail) doesn't carry each
  // exercise's own muscle/measurement-profile data (only the workout's already-aggregated
  // `targetedMuscleCodes`) - fetch each exercise's detail once so the live "Muscles ciblés"
  // preview and each row's "N séries · <profil>" caption stay correct here too, same as for
  // exercises added fresh from search (which already carry this data on the search result).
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
          ? { ...e, muscles: detail.muscles, measurementProfiles: detail.measurementProfiles }
          : e;
      }),
    );
  }, [initialDetailsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (input: CreateOrUpdateWorkoutInput) =>
      workoutId ? workoutService.update(workoutId, input) : workoutService.create(input),
    onSuccess: onSaved,
  });

  const addExercise = (exercise: ExerciseSummary) => {
    setExercises((current) => [
      ...current,
      {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        muscles: exercise.muscles,
        measurementProfiles: exercise.measurementProfiles,
      },
    ]);
    setSearchText("");
  };

  const removeExercise = (index: number) => {
    setExercises((current) => current.filter((_, i) => i !== index));
  };

  const moveExerciseTo = (from: number, to: number) => {
    setExercises((current) => {
      if (to < 0 || to >= current.length || to === from) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const updateExerciseField = (index: number, field: keyof WorkoutExerciseInput, value: string) => {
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
    if (exercises.length === 0) {
      setError(t("workouts.createErrorEmptyExercises"));
      return;
    }
    saveMutation.mutate({
      name,
      description: description.trim() === "" ? null : description.trim(),
      estimatedDurationMinutes: duration.trim() === "" ? null : Number(duration),
      exercises: exercises.map(({ exerciseName, muscles, measurementProfiles, ...rest }) => rest),
    });
  };

  if (isLoadingInitial) {
    return <LoadingState message={t("common.loading")} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScreenHeader title={t("workouts.formTitle")} onBack={onCancel} />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.formScroll}>
        <FadeSlideIn index={0} style={{ gap: spacing.xl }}>
          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: tokens.textPrimary, ...typography.largeTitle }}>{t("workouts.formHeading")}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("workouts.formSubheading")}</Text>
          </View>

          <FormField label={t("workouts.nameLabel")}>
            <TextInput
              style={[styles.fieldInput, { color: tokens.textPrimary }]}
              placeholder={t("workouts.namePlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              value={name}
              onChangeText={setName}
            />
          </FormField>

          <FormField label={t("workouts.description")}>
            <TextInput
              style={[styles.fieldInput, styles.fieldInputMultiline, { color: tokens.textPrimary }]}
              placeholder={t("workouts.descriptionPlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              value={description}
              onChangeText={setDescription}
              multiline
            />
          </FormField>

          <FormField label={t("workouts.estimatedDurationLabel")}>
            <TextInput
              style={[styles.fieldInput, { color: tokens.textPrimary }]}
              placeholder={t("workouts.durationPlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              keyboardType="number-pad"
              value={duration}
              onChangeText={setDuration}
            />
          </FormField>

          <View style={{ gap: spacing.md }}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("workouts.targetedMuscles")}</Text>
            {musclesQuery.data && (
              <WorkoutMuscleVisualization
                muscles={musclesQuery.data}
                targetedMuscleCodes={targetedMuscleCodes}
                view={anatomyView}
                onViewChange={setAnatomyView}
              />
            )}
            {targetedMuscleCodes.length === 0 && (
              <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("workouts.targetedMusclesEmptyHint")}</Text>
            )}
          </View>

          <View style={{ gap: spacing.md }}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>
              {t("workouts.exercisesCount", { count: exercises.length })}
            </Text>

            <View style={[styles.searchRow, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="search" size={17} color={tokens.textSecondary} />
              <TextInput
                style={[styles.searchInput, { color: tokens.textPrimary }]}
                placeholder={t("workouts.searchPlaceholder")}
                placeholderTextColor={tokens.textSecondary}
                value={searchText}
                onChangeText={setSearchText}
              />
              <Pressable
                onPress={() => {
                  const first = searchQuery.data?.content[0];
                  if (first) addExercise(first);
                }}
                disabled={!searchQuery.data?.content.length}
                style={({ pressed }) => [
                  styles.searchAddPill,
                  { backgroundColor: tokens.accent, opacity: searchQuery.data?.content.length ? 1 : 0.4 },
                  pressed && styles.pressed,
                ]}>
                <Text style={{ color: tokens.onAccent, fontSize: 12 }}>{t("workouts.headerAdd")}</Text>
              </Pressable>
            </View>

            {searchText.length > 0 && searchQuery.data && (
              <View style={{ gap: spacing.xs }}>
                {searchQuery.data.content.length === 0 && (
                  <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("exercises.searchEmptyHint")}</Text>
                )}
                {searchQuery.data.content.map((exercise) => (
                  <Card key={exercise.id} onPress={() => addExercise(exercise)} style={styles.searchResultCard}>
                    <Text style={{ color: tokens.textPrimary }}>{exercise.name}</Text>
                  </Card>
                ))}
              </View>
            )}

            {exercises.length === 0 ? (
              <Text style={{ color: tokens.textSecondary }}>{t("workouts.noExercisesYet")}</Text>
            ) : (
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
              </View>
            )}

            {exercises.length > 0 && (
              <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("workouts.reorderHint")}</Text>
            )}
          </View>

          {error && <Text style={{ color: tokens.error }}>{error}</Text>}

          <View style={{ gap: spacing.md }}>
            <Button label={t("workouts.cancel")} onPress={onCancel} variant="secondary" style={{ width: 112 }} />
            <Button label={t("workouts.saveWorkoutCta")} onPress={onSubmit} />
          </View>
        </FadeSlideIn>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  formScroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  fieldBox: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: spacing.md, justifyContent: "center" },
  fieldInput: { fontSize: 13, padding: 0 },
  fieldInputMultiline: { minHeight: 52, textAlignVertical: "top" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, height: 44, borderRadius: radius.md, paddingHorizontal: spacing.md },
  searchInput: { flex: 1, fontSize: 13 },
  searchAddPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  searchResultCard: { marginBottom: 0 },
  exerciseRow: { borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  exerciseRowDragging: { elevation: 6, shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 8, zIndex: 10 },
  exerciseRowTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  gripHandle: { padding: 2 },
  container: { flex: 1, padding: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  bottomBar: { flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderTopWidth: 1 },
  bottomBarButton: { flex: 1 },
  topButton: { marginBottom: spacing.md },
  pressed: { opacity: 0.7 },
  listHeader: {
    borderBottomWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  listHeaderTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  listHeaderAddButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  listHeaderActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  listHeaderActionButton: { flex: 1 },
  workoutCard: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  metaRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  startButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  input: { fontSize: typography.body.fontSize, paddingVertical: spacing.sm },
  standaloneInput: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  smallInput: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.sm, fontSize: typography.callout.fontSize, flex: 1 },
  backLink: { fontSize: typography.body.fontSize, marginBottom: spacing.lg },
  title: { ...typography.title },
  label: {
    fontSize: typography.caption.fontSize,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    textTransform: "uppercase",
  },
  divider: { height: 1 },
  exerciseHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
  exerciseFieldsRow: { flexDirection: "row", gap: spacing.sm },
  editButton: { marginTop: spacing.lg, marginBottom: spacing.sm },
  saveButton: { marginTop: spacing.lg, marginBottom: spacing.xl },
  headerActionButton: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
  },
  cardActions: { flexDirection: "row", gap: spacing.md },
  cardActionButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  detailNameRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  detailName: { flex: 1, fontSize: 28, fontWeight: "700", lineHeight: 34 }, // Figma uses 28px here, not the 34px largeTitle token
  editPill: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  detailCard: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  detailCardHeading: { flexDirection: "row", alignItems: "center", gap: 10 },
  detailCardHeadingSimple: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  detailCardTitle: { flex: 1, ...typography.headline },
  detailRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  detailRowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  deleteLink: { alignSelf: "center", paddingVertical: spacing.sm },
  detailCtaBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
});
