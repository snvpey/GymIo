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
import { LoadingFallback } from "@/components/LoadingFallback";
import { ScreenTransition } from "@/components/ScreenTransition";
import { DetailSkeleton, WorkoutListSkeleton } from "@/components/ScreenSkeletons";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { Card } from "@/components/Card";
import { TagRow } from "@/components/TagRow";
import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton, useHeaderScrollVisibility } from "@/components/ProfileHeaderButton";
import { Button, IconButton } from "@/components/Button";
import { ScreenHeader } from "@/components/ScreenHeader";
import { RowDivider, Section } from "@/components/Section";
import { MAIN_COLOR } from "@/components/body3d/bodyModel";
import { BodyMapView, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { useBodyGestureLock } from "@/components/body3d/useBodyGestureLock";
import { IntelligenceGlow } from "@/components/motion/IntelligenceGlow";
import { ExerciseSummary, MeasurementProfile, MuscleTarget, exerciseService } from "@/services/exerciseService";
import { sessionService } from "@/services/sessionService";
import { muscleService } from "@/services/muscleService";
import { ApiError } from "@/services/apiClient";
import { SessionScreen } from "@/sessions/SessionScreen";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { WorkoutBuilderScreen } from "./WorkoutBuilderScreen";
import { ExercisePicker } from "./ExercisePicker";
import { CreateExerciseForm } from "@/exercises/ExercisesScreen";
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
      <ScreenTransition transitionKey={mode}>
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
            announcement={t("session.headerTitle")}
            onDone={() => setStartAnimationVisible(false)}
          />
        </View>
      </ScreenTransition>
    );
  }

  if (mode === "builder") {
    return (
      <ScreenTransition transitionKey={mode}>
        <WorkoutBuilderScreen onBack={() => setMode("list")} onCreated={invalidateAndReturn} />
      </ScreenTransition>
    );
  }

  if (mode === "edit") {
    return (
      <ScreenTransition transitionKey={mode}>
        <WorkoutForm
          initial={selectedWorkoutId ? detailQuery.data : undefined}
          isLoadingInitial={!!selectedWorkoutId && detailQuery.isLoading}
          onCancel={() => setMode(selectedWorkoutId ? "detail" : "list")}
          onSaved={invalidateAndReturn}
          workoutId={selectedWorkoutId}
        />
      </ScreenTransition>
    );
  }

  if (mode === "detail" && selectedWorkoutId) {
    return (
      <ScreenTransition transitionKey={mode}>
        <WorkoutDetailView
          detail={detailQuery.data}
          isLoading={detailQuery.isPending}
          isError={detailQuery.isError}
          onRetry={() => detailQuery.refetch()}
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
      </ScreenTransition>
    );
  }

  const startWorkout = () => {
    setSelectedWorkoutId(null);
    setMode("edit");
  };

  return (
    <ScreenTransition transitionKey={mode}>
      <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
        <View
          style={[
            styles.listHeader,
            { backgroundColor: tokens.surface, borderBottomColor: tokens.separator, paddingTop: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE },
          ]}>
          {/* GYM-140: one "new workout" entry (the round "+" duplicated "+ Ajouter"), and the
              generator is no longer a black primary competing with every "Commencer": it gets
              the soft AI glow instead. */}
          <View style={styles.listHeaderTop}>
            <Text style={{ color: tokens.textPrimary, ...typography.largeTitle }}>{t("tabs.workouts")}</Text>
          </View>
          <View style={styles.listHeaderActions}>
            <Pressable
              onPress={startWorkout}
              style={({ pressed }) => [styles.headerActionButton, { backgroundColor: tokens.surfaceSecondary }, pressed && styles.pressed]}>
              <Ionicons name="add" size={16} color={tokens.textPrimary} />
              <Text style={{ color: tokens.textPrimary, fontSize: 13 }}>{t("workouts.headerAdd")}</Text>
            </Pressable>
            <IntelligenceGlow borderRadius={radius.pill} thickness={1.5} innerBackground={tokens.surface}>
              <Pressable
                onPress={() => setMode("builder")}
                style={({ pressed }) => [styles.headerActionButton, pressed && styles.pressed]}>
                <Ionicons name="sparkles" size={15} color={tokens.textPrimary} />
                <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "600" }}>{t("workouts.headerGenerate")}</Text>
              </Pressable>
            </IntelligenceGlow>
          </View>
        </View>

        {!workoutsQuery.data && (
          <LoadingFallback
            skeleton={<WorkoutListSkeleton />}
            isError={workoutsQuery.isError}
            onRetry={() => workoutsQuery.refetch()}
          />
        )}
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
    </ScreenTransition>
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
  isError,
  onRetry,
  startError,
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
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStartSession: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [anatomyView, setAnatomyView] = useState<BodyMapView>("front");
  // True while a finger is on the 3D body: the scroll pauses so the body can be handled.
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  const muscleNames = useMemo(() => {
    const byCode = new Map((musclesQuery.data ?? []).map((m) => [m.code, m.name]));
    return (detail?.targetedMuscleCodes ?? []).map((code) => byCode.get(code) ?? code);
  }, [detail, musclesQuery.data]);
  const totalSets = detail?.exercises.reduce((sum, e) => sum + (e.targetSets ?? 0), 0) ?? 0;

  const confirmDelete = () => {
    if (!detail) return;
    showAlert(t("workouts.deleteConfirmTitle"), t("workouts.deleteConfirmMessage", { name: detail.name }), [
      { text: t("workouts.cancel"), style: "cancel" },
      { text: t("workouts.delete"), style: "destructive", onPress: onDelete },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      {/* One edit entry point (header), instead of a pencil on every block. */}
      <ScreenHeader
        title={t("workouts.detailTitle")}
        onBack={onBack}
        actionLabel={detail ? t("workouts.edit") : undefined}
        onAction={detail ? onEdit : undefined}
      />

      {!detail && (isLoading || isError) && (
        <LoadingFallback skeleton={<DetailSkeleton />} isError={isError} onRetry={onRetry} />
      )}

      {detail && (
        <ScrollView
          scrollEnabled={!bodyLocked}
          style={{ flex: 1 }}
          contentContainerStyle={styles.detailScroll}>
          <FadeSlideIn index={0} style={{ gap: spacing.xl }}>
            <View style={{ gap: spacing.sm }}>
              <Text style={[styles.detailName, { color: tokens.textPrimary }]}>{detail.name}</Text>
              {detail.description && (
                <Text style={[styles.detailDescription, { color: tokens.textSecondary }]}>{detail.description}</Text>
              )}
              <View style={styles.metaRow}>
                <MetaItem icon="barbell-outline" label={t("workouts.metaExercises", { count: detail.exercises.length })} />
                {totalSets > 0 && <MetaItem icon="layers-outline" label={t("workouts.metaSets", { count: totalSets })} />}
                {detail.estimatedDurationMinutes != null && (
                  <MetaItem icon="time-outline" label={t("workouts.metaMinutes", { count: detail.estimatedDurationMinutes })} />
                )}
              </View>
            </View>

            <Section title={t("workouts.exercises")}>
              {detail.exercises.map((exercise, index) => (
                <View key={`${exercise.exerciseId}-${index}`}>
                  {index > 0 && <RowDivider inset={spacing.lg + 28 + spacing.md} />}
                  <View style={styles.detailExerciseRow}>
                    <View style={[styles.orderBadge, { backgroundColor: tokens.surfaceSecondary }]}>
                      <Text style={[styles.orderBadgeText, { color: tokens.textPrimary }]}>{index + 1}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }} numberOfLines={2}>
                        {exercise.exerciseName}
                      </Text>
                      <Text style={[styles.targetLine, { color: tokens.textSecondary }]}>{exerciseTargetSummary(exercise, t)}</Text>
                    </View>
                  </View>
                </View>
              ))}
            </Section>

            <Section title={t("workouts.targetedMuscles")} contentStyle={styles.musclesCard}>
              {musclesQuery.data && (
                <WorkoutMuscleVisualization
                  muscles={musclesQuery.data}
                  targetedMuscleCodes={detail.targetedMuscleCodes}
                  view={anatomyView}
                  onViewChange={setAnatomyView}
                  height={300}
                />
              )}
              {muscleNames.length > 0 && (
                <View style={styles.chipRow}>
                  {muscleNames.map((name) => (
                    <View key={name} style={[styles.muscleChip, { backgroundColor: tokens.surfaceSecondary }]}>
                      <View style={[styles.muscleChipDot, { backgroundColor: MAIN_COLOR }]} />
                      <Text style={{ color: tokens.textPrimary, ...typography.caption }}>{name}</Text>
                    </View>
                  ))}
                </View>
              )}
              <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("workouts.muscleMapReadOnlyHint")}</Text>
            </Section>

            {startError && <Text style={{ color: tokens.error, ...typography.callout }}>{startError}</Text>}

            <Pressable
              onPress={confirmDelete}
              accessibilityRole="button"
              style={({ pressed }) => [styles.destructiveRow, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
              <Ionicons name="trash-outline" size={18} color={tokens.error} />
              <Text style={{ color: tokens.error, ...typography.body }}>{t("workouts.deleteWorkout")}</Text>
            </Pressable>
          </FadeSlideIn>
        </ScrollView>
      )}

      {detail && (
        <View
          style={[
            styles.bottomBar,
            { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
          ]}>
          <Button label={t("workouts.startWorkoutCta")} onPress={onStartSession} style={styles.bottomBarButton} />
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

/** "3 × 10 · 40 kg · repos 90 s", from whatever targets the exercise has. */
function exerciseTargetSummary(
  exercise: Pick<WorkoutExerciseInput, "targetSets" | "targetReps" | "targetDurationSeconds" | "targetLoadKg" | "restSeconds">,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const parts: string[] = [];
  const sets = exercise.targetSets;
  if (exercise.targetDurationSeconds) {
    parts.push(sets ? `${sets} × ${exercise.targetDurationSeconds} s` : `${exercise.targetDurationSeconds} s`);
  } else if (sets || exercise.targetReps) {
    parts.push(`${sets ?? "?"} × ${exercise.targetReps ?? "?"}`);
  }
  if (exercise.targetLoadKg) parts.push(`${exercise.targetLoadKg} kg`);
  if (exercise.restSeconds) parts.push(t("workouts.restShort", { seconds: exercise.restSeconds }));
  return parts.length > 0 ? parts.join(" · ") : t("workouts.noTargets");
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

/** One labeled field inside the grouped "Informations" card of the workout form. */
function InfoField({ label, children }: { label: string; children: React.ReactNode }) {
  const { tokens } = useTheme();
  return (
    <View style={styles.infoField}>
      <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{label}</Text>
      {children}
    </View>
  );
}

type TargetField = "targetSets" | "targetReps" | "targetDurationSeconds" | "targetLoadKg" | "restSeconds";

/** Target fields shown for an exercise, from how it is measured (reps or time, with or without load). */
function targetFieldsFor(profiles: MeasurementProfile[]): { field: TargetField; labelKey: string; decimal?: boolean }[] {
  const timed = profiles.includes("TIME") || profiles.includes("WEIGHTED_TIME");
  const weighted = profiles.length === 0 || profiles.includes("WEIGHTED_REPS") || profiles.includes("WEIGHTED_TIME");
  return [
    { field: "targetSets", labelKey: "workouts.fieldSets" },
    timed ? { field: "targetDurationSeconds", labelKey: "workouts.fieldDuration" } : { field: "targetReps", labelKey: "workouts.fieldReps" },
    ...(weighted ? [{ field: "targetLoadKg" as const, labelKey: "workouts.fieldLoad", decimal: true }] : []),
    { field: "restSeconds", labelKey: "workouts.fieldRest" },
  ];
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

  const fields = targetFieldsFor(exercise.measurementProfiles);

  return (
    <Animated.View
      onLayout={(e) => {
        rowHeightRef.current = e.nativeEvent.layout.height || EXERCISE_ROW_ESTIMATED_HEIGHT;
      }}
      style={[styles.exerciseRow, { backgroundColor: tokens.surface, transform: [{ translateY }] }, dragging && styles.exerciseRowDragging]}>
      <View style={styles.exerciseRowTop}>
        <View
          {...panResponder.panHandlers}
          style={styles.gripHandle}
          accessibilityLabel={t("workouts.reorderHandle")}>
          <Ionicons name="reorder-three-outline" size={22} color={tokens.textTertiary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600" }} numberOfLines={2}>
            {exercise.exerciseName}
          </Text>
          <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
            {exercise.measurementProfiles.length > 0 ? t(measurementProfileKey(exercise.measurementProfiles)) : " "}
          </Text>
        </View>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t("workouts.removeExercise", { name: exercise.exerciseName })}
          style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}>
          <Ionicons name="trash-outline" size={18} color={tokens.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.exerciseFieldsRow}>
        {fields.map(({ field, labelKey, decimal }) => (
          <View key={field} style={styles.targetCell}>
            <Text style={[styles.targetLabel, { color: tokens.textSecondary }]} numberOfLines={1}>
              {t(labelKey)}
            </Text>
            <TextInput
              style={[styles.targetInput, { backgroundColor: tokens.surfaceSecondary, color: tokens.textPrimary }]}
              placeholder="-"
              placeholderTextColor={tokens.textTertiary}
              keyboardType={decimal ? "decimal-pad" : "number-pad"}
              value={exercise[field]?.toString() ?? ""}
              onChangeText={(v) => onUpdateField(index, field, v)}
              accessibilityLabel={`${t(labelKey)} ${exercise.exerciseName}`}
            />
          </View>
        ))}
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
  const insets = useSafeAreaInsets();

  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [duration, setDuration] = useState(initial?.estimatedDurationMinutes?.toString() ?? "");
  const [exercises, setExercises] = useState<FormExercise[]>(
    initial?.exercises.map((e) => ({ ...e, exerciseName: e.exerciseName, muscles: [], measurementProfiles: [] })) ?? [],
  );
  const [anatomyView, setAnatomyView] = useState<BodyMapView>("front");
  // True while a finger is on the 3D body: the scroll pauses so the body can be handled.
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const [error, setError] = useState<string | null>(null);
  // Custom exercise created from the form: shown in place of the form, then added to the workout.
  const [creatingExercise, setCreatingExercise] = useState(false);
  const queryClient = useQueryClient();

  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  // GYM-139: the form mounts while the workout detail is still loading (skeleton below), so the
  // useState initialisers above ran with `initial` undefined and "Modifier" opened on empty
  // placeholders. Fill the fields once, when the workout arrives.
  const hydratedFor = useRef<string | null>(initial ? initial.id : null);
  useEffect(() => {
    if (!initial || hydratedFor.current === initial.id) return;
    hydratedFor.current = initial.id;
    setName(initial.name ?? "");
    setDescription(initial.description ?? "");
    setDuration(initial.estimatedDurationMinutes?.toString() ?? "");
    setExercises(initial.exercises.map((e) => ({ ...e, exerciseName: e.exerciseName, muscles: [], measurementProfiles: [] })));
  }, [initial]);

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
  };

  const addedExerciseIds = useMemo(() => new Set(exercises.map((e) => e.exerciseId)), [exercises]);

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
    return <DetailSkeleton />;
  }

  if (creatingExercise) {
    // Same form as the Exercises tab; the form state above stays as is (same component).
    return (
      <CreateExerciseForm
        muscles={(musclesQuery.data ?? []).filter((m) => m.parentCode !== null)}
        onCancel={() => setCreatingExercise(false)}
        onCreated={(created) => {
          queryClient.invalidateQueries({ queryKey: ["exercises"] });
          addExercise(created);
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
        contentContainerStyle={styles.formScroll}
        keyboardShouldPersistTaps="handled">
        <FadeSlideIn index={0} style={{ gap: spacing.xl }}>
          <Section title={t("workouts.infoSection")}>
            <InfoField label={t("workouts.nameLabel")}>
              <TextInput
                style={[styles.infoInput, { color: tokens.textPrimary }]}
                placeholder={t("workouts.namePlaceholder")}
                placeholderTextColor={tokens.textTertiary}
                value={name}
                onChangeText={setName}
              />
            </InfoField>
            <RowDivider inset={spacing.lg} />
            <InfoField label={t("workouts.estimatedDurationMinutesLabel")}>
              <TextInput
                style={[styles.infoInput, { color: tokens.textPrimary }]}
                placeholder={t("workouts.durationPlaceholder")}
                placeholderTextColor={tokens.textTertiary}
                keyboardType="number-pad"
                value={duration}
                onChangeText={setDuration}
              />
            </InfoField>
            <RowDivider inset={spacing.lg} />
            <InfoField label={t("workouts.description")}>
              <TextInput
                style={[styles.infoInput, styles.infoInputMultiline, { color: tokens.textPrimary }]}
                placeholder={t("workouts.descriptionPlaceholder")}
                placeholderTextColor={tokens.textTertiary}
                value={description}
                onChangeText={setDescription}
                multiline
              />
            </InfoField>
          </Section>

          <Section title={t("workouts.addExercisesSection")} card={false}>
            <ExercisePicker
              muscles={musclesQuery.data ?? []}
              addedExerciseIds={addedExerciseIds}
              onAdd={addExercise}
              onCreateCustom={() => setCreatingExercise(true)}
            />
          </Section>

          <Section
            title={t("workouts.pickerAddedHeading")}
            aside={t("workouts.metaExercises", { count: exercises.length })}
            card={false}
            footer={exercises.length > 1 ? t("workouts.reorderHint") : undefined}>
            {exercises.length === 0 ? (
              <View style={[styles.emptyExercises, { backgroundColor: tokens.surface }]}>
                <Ionicons name="barbell-outline" size={22} color={tokens.textTertiary} />
                <Text style={{ color: tokens.textSecondary, ...typography.callout, textAlign: "center" }}>
                  {t("workouts.emptyExercisesHint")}
                </Text>
              </View>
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
          </Section>

          {/* Synthesis of what the workout targets, under the exercise list. */}
          <Section title={t("workouts.targetedMuscles")} contentStyle={styles.musclesCard}>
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
          </Section>
        </FadeSlideIn>
      </ScrollView>

      <View
        style={[
          styles.bottomBarColumn,
          { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
        ]}>
        {(error || saveMutation.isError) && (
          <Text style={{ color: tokens.error, ...typography.caption }}>{error ?? t("workouts.saveError")}</Text>
        )}
        <View style={styles.bottomBarRow}>
          <Button label={t("workouts.cancel")} onPress={onCancel} variant="secondary" style={styles.cancelButton} />
          <Button
            label={t("workouts.saveWorkoutCta")}
            onPress={onSubmit}
            loading={saveMutation.isPending}
            style={styles.bottomBarButton}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  formScroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  detailScroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  detailName: { fontSize: 28, fontWeight: "700", lineHeight: 34 },
  detailDescription: { ...typography.callout, lineHeight: 21 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, rowGap: spacing.xs, marginTop: spacing.xs },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  detailExerciseRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 60 },
  orderBadge: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  orderBadgeText: { fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  targetLine: { ...typography.caption, fontVariant: ["tabular-nums"] },
  musclesCard: { padding: spacing.lg, gap: spacing.md },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  muscleChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  muscleChipDot: { width: 8, height: 8, borderRadius: 4 },
  destructiveRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, minHeight: 50, borderRadius: radius.lg },
  bottomBar: { flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  bottomBarColumn: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  bottomBarRow: { flexDirection: "row", gap: spacing.md },
  bottomBarButton: { flex: 1 },
  cancelButton: { width: 112 },
  infoField: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 4 },
  infoInput: { ...typography.body, padding: 0, minHeight: 24 },
  infoInputMultiline: { minHeight: 64, textAlignVertical: "top" },
  emptyExercises: { borderRadius: radius.lg, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg, alignItems: "center", gap: spacing.sm },
  exerciseRow: { borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.md, gap: spacing.sm },
  exerciseRowTop: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  gripHandle: { width: 32, height: 44, alignItems: "center", justifyContent: "center" },
  removeButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -spacing.sm },
  exerciseFieldsRow: { flexDirection: "row", gap: spacing.sm },
  targetCell: { flex: 1, minWidth: 0, gap: 4 },
  targetLabel: { fontSize: 11, fontWeight: "500" },
  targetInput: { height: 40, borderRadius: radius.sm, textAlign: "center", fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"], paddingHorizontal: 4, minWidth: 0 },
  fieldBox: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: spacing.md, justifyContent: "center" },
  fieldInput: { fontSize: 13, padding: 0 },
  fieldInputMultiline: { minHeight: 52, textAlignVertical: "top" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, height: 44, borderRadius: radius.md, paddingHorizontal: spacing.md },
  searchInput: { flex: 1, fontSize: 13 },
  searchAddPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  searchResultCard: { marginBottom: 0 },
  exerciseRowDragging: { elevation: 6, shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 8, zIndex: 10 },
  container: { flex: 1, padding: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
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
  },
  divider: { height: 1 },
  exerciseHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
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
