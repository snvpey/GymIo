import React, { useEffect, useRef, useState } from "react";
import { FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { useDeviceInsets } from "@/components/TopBanners";
import { ScreenHeader } from "@/components/ScreenHeader";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { ExerciseSummary, exerciseService } from "@/services/exerciseService";
import { CreateSetInput, SessionExercise, sessionService } from "@/services/sessionService";
import { formatEstimatedCalories } from "@/utils/calories";
import { WorkoutExercise, workoutService } from "@/services/workoutService";
import { useVideoPlayer, VideoView } from "expo-video";
import { useNetworkStatus } from "@/network/useNetworkStatus";
import { isLocalSetId, mergeSetsWithQueue, useOfflineQueueStore } from "@/sessions/offlineSetQueue";
import { useRestTimerStore } from "@/sessions/useRestTimerStore";
import { RestTimerCard } from "@/sessions/RestTimerCard";
import { completedExerciseCount, plannedSetCount } from "@/sessions/sessionProgress";

/** mm:ss, or h:mm:ss once a session runs past an hour. */
function formatElapsed(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const sec = totalSeconds % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function SessionScreen({
  sessionId,
  onBack,
  onComplete,
  onCancel,
}: {
  sessionId: string;
  onBack: () => void;
  onComplete?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  // The add-exercise picker is a full-screen Modal covering the top banners: real status bar inset.
  const deviceInsets = useDeviceInsets();
  const queryClient = useQueryClient();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardOffsets = useRef<Record<number, number>>({});

  const detailQuery = useQuery({ queryKey: ["session", sessionId], queryFn: () => sessionService.getDetail(sessionId) });
  // Pulls the workout's planned sets/reps/load per exercise, so each exercise card below can
  // pre-render the right number of series rows (Figma always shows a fixed set of rows to fill
  // in, e.g. "4 séries") instead of the old flat "add one set at a time" list.
  const workoutQuery = useQuery({
    queryKey: ["workout", detailQuery.data?.workoutId],
    queryFn: () => workoutService.getDetail(detailQuery.data!.workoutId),
    enabled: !!detailQuery.data?.workoutId,
  });

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (detailQuery.data?.status !== "IN_PROGRESS") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [detailQuery.data?.status]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["session", sessionId] });
    queryClient.invalidateQueries({ queryKey: ["sessions"] });
  };

  const completeMutation = useMutation({
    mutationFn: () => sessionService.complete(sessionId),
    onSuccess: () => {
      useRestTimerStore.getState().skip();
      invalidate();
      onComplete?.();
    },
  });
  const cancelMutation = useMutation({
    mutationFn: () => sessionService.cancel(sessionId),
    onSuccess: () => {
      useRestTimerStore.getState().skip();
      invalidate();
      onCancel?.();
    },
  });

  const [addExerciseVisible, setAddExerciseVisible] = useState(false);
  const [addExerciseQuery, setAddExerciseQuery] = useState("");
  const addExerciseSearchQuery = useQuery({
    queryKey: ["exercises-picker", "session-add", addExerciseQuery],
    queryFn: () => exerciseService.search({ q: addExerciseQuery || null }),
    enabled: addExerciseVisible,
  });
  const addExerciseMutation = useMutation({
    mutationFn: (exerciseId: string) => sessionService.addExercise(sessionId, exerciseId),
    onSuccess: () => {
      invalidate();
      setAddExerciseVisible(false);
      setAddExerciseQuery("");
    },
  });
  // Only ever touches this session's own exercise slots (session_exercises) - the Workout
  // template it was started from is never written to, so this can't affect other sessions or
  // future runs of the same workout. See the backend note on SessionExercise.
  const removeExerciseMutation = useMutation({
    mutationFn: (sessionExerciseId: string) => sessionService.removeExercise(sessionId, sessionExerciseId),
    onSuccess: invalidate,
  });

  const confirmRemoveExercise = (sessionExerciseId: string, exerciseName: string) => {
    showAlert(
      t("session.removeExerciseConfirmTitle"),
      t("session.removeExerciseConfirmMessage", { name: exerciseName }),
      [
        { text: t("workouts.back"), style: "cancel" },
        {
          text: t("session.removeExerciseConfirmAction"),
          style: "destructive",
          onPress: () => removeExerciseMutation.mutate(sessionExerciseId),
        },
      ],
    );
  };

  if (detailQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }
  if (detailQuery.isError || !detailQuery.data) {
    return <EmptyState icon="alert-circle-outline" message={t("common.error")} />;
  }

  const session = detailQuery.data;
  const inProgress = session.status === "IN_PROGRESS";
  const targetByExerciseId = new Map((workoutQuery.data?.exercises ?? []).map((e) => [e.exerciseId, e]));

  const elapsedSeconds = Math.max(0, Math.floor((now - new Date(session.startedAt).getTime()) / 1000));
  const performedCount = completedExerciseCount(
    session.exercises.map((e) => ({
      doneSets: e.sets.length,
      targetSets: targetByExerciseId.get(e.exerciseId)?.targetSets ?? 0,
    })),
  );
  const totalCount = session.exercises.length;
  // Progress is now based on remaining SERIES across the whole session, not just on how many
  // exercises have at least one set done - "en fonction des nombres de séries qu'il reste". Each
  // exercise's planned row count mirrors SessionExerciseCard's own minRows logic (target sets if
  // the workout declared any, otherwise sets already done, otherwise 1) so this total matches
  // what's actually rendered as rows, excluding rows the user manually added beyond the plan.
  const totalPlannedSets = session.exercises.reduce((sum, e) => {
    const targetSets = targetByExerciseId.get(e.exerciseId)?.targetSets ?? 0;
    return sum + plannedSetCount(e.sets.length, targetSets);
  }, 0);
  const totalDoneSets = session.exercises.reduce((sum, e) => sum + e.sets.length, 0);
  const progressRatio = totalPlannedSets > 0 ? Math.min(1, totalDoneSets / totalPlannedSets) : 0;
  const progressPercent = Math.round(progressRatio * 100);
  const sessionCalories = formatEstimatedCalories(session.estimatedCalories);

  const goToNextExercise = () => {
    const nextIncomplete = session.exercises.findIndex((e) => e.sets.length === 0);
    const targetIndex = nextIncomplete === -1 ? session.exercises.length - 1 : nextIncomplete;
    const y = cardOffsets.current[targetIndex];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.lg), animated: true });
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScreenHeader
        title={t("session.headerTitle")}
        onBack={onBack}
        actionLabel={inProgress ? t("session.headerFinish") : undefined}
        onAction={inProgress ? () => completeMutation.mutate() : undefined}
      />

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md }}>
        <View style={[styles.progressCard, { backgroundColor: tokens.surface }]}>
          <View style={styles.progressHeading}>
            {/* flex + minWidth 0: a long workout name wraps instead of pushing the timer off the card. */}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{session.workoutName}</Text>
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                {t("session.exercisesProgress", { done: performedCount, total: totalCount })}
                {inProgress ? ` · ${t("session.progressPercent", { percent: progressPercent })}` : ""}
              </Text>
              {sessionCalories != null && (
                <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                  {t("session.estimatedCalories", { value: sessionCalories })}
                </Text>
              )}
            </View>
            {inProgress && (
              <View style={{ alignItems: "flex-end", gap: 2, flexShrink: 0 }}>
                <Text style={{ color: tokens.textPrimary, ...typography.headline, fontVariant: ["tabular-nums"] }}>
                  {formatElapsed(elapsedSeconds)}
                </Text>
                <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("session.elapsedTime")}</Text>
              </View>
            )}
          </View>
          <View style={[styles.progressTrack, { backgroundColor: tokens.surfaceSecondary }]}>
            <View
              style={[
                styles.progressValue,
                { backgroundColor: tokens.accent, width: `${Math.round(progressRatio * 100)}%` },
              ]}
            />
          </View>
        </View>

        {inProgress && (
          <Pressable
            onPress={() => setAddExerciseVisible(true)}
            style={({ pressed }) => [styles.addExerciseRow, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
            <View style={[styles.addExerciseIcon, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="add" size={18} color={tokens.textPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("session.addExerciseTitle")}</Text>
              <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("session.addExerciseSubtitle")}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
          </Pressable>
        )}

        {session.exercises.map((exercise, index) => (
          <View
            key={exercise.sessionExerciseId}
            onLayout={(e) => {
              cardOffsets.current[index] = e.nativeEvent.layout.y;
            }}>
            <FadeSlideIn index={index}>
              <SessionExerciseCard
                sessionId={sessionId}
                exercise={exercise}
                target={targetByExerciseId.get(exercise.exerciseId)}
                editable={inProgress}
                defaultExpanded={index === 0}
                onChanged={invalidate}
                onRemove={() => confirmRemoveExercise(exercise.sessionExerciseId, exercise.exerciseName)}
              />
            </FadeSlideIn>
          </View>
        ))}

        {inProgress && (
          // Not on the Figma bottom bar (Terminer / Exercice suivant only) — kept as an
          // understated link so abandoning a session doesn't require completing it first.
          <Pressable onPress={() => cancelMutation.mutate()} style={styles.cancelLink} hitSlop={8}>
            <Text style={{ color: tokens.error, ...typography.callout }}>{t("session.cancel")}</Text>
          </Pressable>
        )}
      </ScrollView>

      {inProgress && <RestTimerCard />}

      {inProgress && (
        <View
          style={[
            styles.actionBar,
            { backgroundColor: tokens.groupedBackground, paddingBottom: insets.bottom + spacing.md },
          ]}>
          <Pressable
            onPress={() => completeMutation.mutate()}
            style={({ pressed }) => [styles.actionButton, { backgroundColor: tokens.surfaceSecondary }, pressed && styles.pressed]}>
            <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("session.complete")}</Text>
          </Pressable>
          <Pressable
            onPress={goToNextExercise}
            style={({ pressed }) => [styles.actionButton, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
            <Text style={{ color: tokens.onAccent, fontSize: 15, fontWeight: "500" }}>{t("session.nextExercise")}</Text>
          </Pressable>
        </View>
      )}

      {/* Full-screen picker instead of the old small centered card - "un écran similaire à
          celui de exercice" (photo + name rows, like ExercisesScreen's ExoCard) rather than a
          cramped plain-text list. */}
      <Modal
        visible={addExerciseVisible}
        animationType="slide"
        onRequestClose={() => setAddExerciseVisible(false)}>
        <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: deviceInsets.top }}>
          <View style={[styles.addExerciseModalHeader, { borderBottomColor: tokens.separator }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.title }}>{t("session.addExerciseTitle")}</Text>
            <Pressable
              onPress={() => setAddExerciseVisible(false)}
              hitSlop={8}
              style={[styles.modalCloseButton, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="close" size={18} color={tokens.textPrimary} />
            </Pressable>
          </View>

          <View style={[styles.addExerciseSearchField, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
            <Ionicons name="search" size={16} color={tokens.textSecondary} />
            <TextInput
              style={[styles.addExerciseSearchInput, { color: tokens.textPrimary }]}
              placeholder={t("exercises.search")}
              placeholderTextColor={tokens.textTertiary}
              autoFocus
              value={addExerciseQuery}
              onChangeText={setAddExerciseQuery}
            />
          </View>

          <FlatList
            data={addExerciseSearchQuery.data?.content ?? []}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.addExerciseList}
            renderItem={({ item }: { item: ExerciseSummary }) => (
              <Pressable
                onPress={() => addExerciseMutation.mutate(item.id)}
                disabled={addExerciseMutation.isPending}
                style={({ pressed }) => [styles.exoRow, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
                <View style={styles.exoRowPhoto}>
                  {item.photoUrl ? (
                    <Image source={{ uri: item.photoUrl }} style={styles.exoRowImage} resizeMode="cover" />
                  ) : (
                    <View style={[styles.exoRowImage, styles.exoCardPlaceholder, { backgroundColor: tokens.surfaceSecondary }]}>
                      <Ionicons name="barbell-outline" size={22} color={tokens.textTertiary} />
                    </View>
                  )}
                </View>
                <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500", flex: 1 }}>
                  {item.name}
                </Text>
                <Ionicons name="add-circle-outline" size={22} color={tokens.accent} />
              </Pressable>
            )}
            ListEmptyComponent={
              <Text style={{ color: tokens.textSecondary, paddingVertical: spacing.md, textAlign: "center" }}>
                {t("exercises.noResults")}
              </Text>
            }
          />
        </View>
      </Modal>
    </View>
  );
}

// A confirmed set's stored value, or a user's in-progress edit of it, as plain text - "" means
// "no value" either way. Kept as a free function (not a hook) since it's pure string/number
// plumbing shared by both columns of a row.
function parseSetNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed.replace(",", "."));
  return Number.isNaN(n) ? null : n;
}

function SessionExerciseCard({
  sessionId,
  exercise,
  target,
  editable,
  defaultExpanded,
  onChanged,
  onRemove,
}: {
  sessionId: string;
  exercise: SessionExercise;
  target: WorkoutExercise | undefined;
  editable: boolean;
  defaultExpanded: boolean;
  onChanged: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const { isOffline } = useNetworkStatus();
  const pendingActions = useOfflineQueueStore((s) => s.actions);
  const enqueueCreate = useOfflineQueueStore((s) => s.enqueueCreate);
  const patchOrEnqueueUpdate = useOfflineQueueStore((s) => s.patchOrEnqueueUpdate);
  const removeOrEnqueueDelete = useOfflineQueueStore((s) => s.removeOrEnqueueDelete);
  const startRest = useRestTimerStore((s) => s.start);
  // Planned rest for this exercise: the session slot's own value (copied from the workout at
  // start, or set when the exercise was added), falling back to the workout template's.
  const plannedRestSeconds = exercise.plannedRestSeconds ?? target?.restSeconds ?? null;
  // Cards are now collapsible ("comme sur la maquette") - only the first/active exercise starts
  // open, the rest start collapsed, and tapping the header toggles either one.
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  const exerciseDetailQuery = useQuery({
    queryKey: ["exercise", exercise.exerciseId],
    queryFn: () => exerciseService.getDetail(exercise.exerciseId),
  });

  const profiles = exerciseDetailQuery.data?.measurementProfiles ?? [];
  const repsAllowed = profiles.includes("BODYWEIGHT_REPS") || profiles.includes("WEIGHTED_REPS");
  const durationAllowed = profiles.includes("TIME") || profiles.includes("WEIGHTED_TIME");
  const valueColumn: "reps" | "duration" = durationAllowed && !repsAllowed ? "duration" : "reps";
  const videoUrl = exerciseDetailQuery.data?.videoUrl ?? null;

  // Sets come back from the API in creation order; sorting defensively by orderIndex keeps a
  // planned row's position (and therefore which row a new set "completes") stable even if that
  // ever changes server-side.
  //
  // Merging in whatever this exercise still has queued offline (see offlineSetQueue.ts) means a
  // set logged with no connection shows up immediately, exactly like an already-synced one - the
  // row doesn't wait for a server round-trip that, offline, will never come until reconnect.
  const mergedSets = mergeSetsWithQueue(exercise.sets, pendingActions, exercise.sessionExerciseId);
  const sortedSets = [...mergedSets].sort((a, b) => a.orderIndex - b.orderIndex);

  const [extraRows, setExtraRows] = useState(0);
  const targetSets = target?.targetSets ?? 0;
  const minRows = targetSets > 0 ? targetSets : sortedSets.length > 0 ? sortedSets.length : 1;
  const plannedRows = editable ? Math.max(minRows, sortedSets.length) + extraRows : sortedSets.length;

  const createSetMutation = useMutation({
    mutationFn: (input: CreateSetInput) => sessionService.createSet(sessionId, exercise.sessionExerciseId, input),
    onSuccess: onChanged,
  });
  // A confirmed set can still be edited - re-tapping the checkmark then PUTs the new values onto
  // the same set instead of creating a duplicate ("on peut modifier le nombre mais il faudra la
  // revalider").
  const updateSetMutation = useMutation({
    mutationFn: ({ setId, input }: { setId: string; input: CreateSetInput }) => sessionService.updateSet(setId, input),
    onSuccess: onChanged,
  });
  const deleteSetMutation = useMutation({
    mutationFn: (setId: string) => sessionService.deleteSet(setId),
    onSuccess: onChanged,
  });

  // Keyed by the set's own id once one exists (so an edit's dirty-check always compares against
  // that exact set), or "new-<row>" before a set has ever been confirmed for that row.
  const [drafts, setDrafts] = useState<Record<string, { weight: string; value: string }>>({});

  const metaLabel = targetSets
    ? t(valueColumn === "reps" ? "session.exerciseMetaReps" : "session.exerciseMetaDuration", { count: targetSets })
    : t(valueColumn === "reps" ? "session.exerciseMetaRepsNoCount" : "session.exerciseMetaDurationNoCount");

  return (
    <View testID={`session-exercise-${exercise.exerciseCode}`} style={[styles.exerciseCard, { backgroundColor: tokens.surface }]}>
      <Pressable onPress={() => setExpanded((current) => !current)} style={styles.exerciseCardHeading}>
        <Pressable
          onPress={() => videoUrl && setVideoModalOpen(true)}
          disabled={!videoUrl}
          hitSlop={4}
          style={[styles.cardThumb, { backgroundColor: tokens.surfaceSecondary }]}>
          {exerciseDetailQuery.data?.photoUrl ? (
            <Image source={{ uri: exerciseDetailQuery.data.photoUrl }} style={styles.cardThumbImage} resizeMode="cover" />
          ) : (
            <Ionicons name="barbell-outline" size={18} color={tokens.textTertiary} />
          )}
          {videoUrl && (
            <View style={[styles.cardThumbPlayBadge, { backgroundColor: tokens.textPrimary }]}>
              <Ionicons name="play" size={9} color={tokens.groupedBackground} />
            </View>
          )}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{exercise.exerciseName}</Text>
          <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{metaLabel}</Text>
        </View>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={tokens.textTertiary} />
        {editable && (
          <Pressable onPress={onRemove} hitSlop={8} style={styles.cardMenuButton}>
            <Ionicons name="ellipsis-horizontal" size={18} color={tokens.textSecondary} />
          </Pressable>
        )}
      </Pressable>

      {expanded && (
        <>
          <View style={styles.columnLabels}>
            <View style={{ width: 28 }} />
            <Text style={[styles.columnLabel, { color: tokens.textSecondary }]}>{t("session.weightColumn")}</Text>
            <Text style={[styles.columnLabel, { color: tokens.textSecondary }]}>
              {valueColumn === "reps" ? t("session.repsColumn") : t("session.durationColumn")}
            </Text>
            <View style={{ width: 36 }} />
          </View>

          {Array.from({ length: plannedRows }).map((_, row) => {
            const set = sortedSets[row];
            const isDone = !!set;
            const draftKey = set ? set.id : `new-${row}`;
            const rawDraft = drafts[draftKey];
            const savedValue = set ? (valueColumn === "reps" ? set.repetitions : set.durationSeconds) : null;
            const weightText = rawDraft !== undefined ? rawDraft.weight : set?.externalLoadKg != null ? String(set.externalLoadKg) : "";
            const valueText = rawDraft !== undefined ? rawDraft.value : savedValue != null ? String(savedValue) : "";
            // Edited-since-confirm is compared numerically (not by string), so retyping "68" as
            // "68,0" or a value round-tripped through the server doesn't get stuck flagged dirty.
            const dirty =
              isDone && set != null && (parseSetNumber(weightText) !== (set.externalLoadKg ?? null) || parseSetNumber(valueText) !== savedValue);
            // A dirty row looks and behaves exactly like an unconfirmed one (still editable,
            // neutral colors) until it's re-validated - "confirmed" styling only applies once
            // isDone AND clean.
            const confirmed = isDone && !dirty;

            const updateDraft = (field: "weight" | "value", text: string) => {
              setDrafts((current) => ({
                ...current,
                [draftKey]: {
                  weight: field === "weight" ? text : (current[draftKey]?.weight ?? weightText),
                  value: field === "value" ? text : (current[draftKey]?.value ?? valueText),
                },
              }));
            };

            const buildInput = (): CreateSetInput => ({
              externalLoadKg: parseSetNumber(weightText),
              repetitions: valueColumn === "reps" ? parseSetNumber(valueText) : null,
              durationSeconds: valueColumn === "duration" ? parseSetNumber(valueText) : null,
            });

            const onPressCheck = () => {
              // Offline: never call the API - queue the action and let the merged sortedSets
              // above show the result immediately (see offlineSetQueue.ts). A set that's still
              // only local (isLocalSetId) never went through the API in the first place, so
              // editing/deleting it always stays purely local even once back online, since the
              // queue itself already collapsed it down to one pending action.
              if (!isDone) {
                // No value at all is now a valid, deliberate empty set ("une série sans rep ni
                // temps ni poids") - it just counts for zero, it isn't refused.
                if (isOffline) {
                  enqueueCreate(sessionId, exercise.sessionExerciseId, buildInput());
                } else {
                  createSetMutation.mutate(buildInput());
                }
                // A newly validated series starts the rest timer (BESOIN section 27, KAN-61).
                // Local and clock-based, so it works offline too. Re-validating an edited series
                // or un-checking one doesn't restart it.
                if (plannedRestSeconds != null && plannedRestSeconds > 0) {
                  startRest(plannedRestSeconds, exercise.exerciseName);
                }
              } else if (dirty) {
                if (isOffline || isLocalSetId(set!.id)) {
                  patchOrEnqueueUpdate(set!.id, sessionId, buildInput());
                } else {
                  updateSetMutation.mutate({ setId: set!.id, input: buildInput() });
                }
              } else {
                if (isOffline || isLocalSetId(set!.id)) {
                  removeOrEnqueueDelete(set!.id, sessionId);
                } else {
                  deleteSetMutation.mutate(set!.id);
                }
              }
            };

            // Still queued for the next reconnect (either a whole new set, or an edit on top
            // of an already-synced one) - a small badge so a set logged with no signal still
            // reads as trustworthy instead of looking identical to one nobody's touched yet.
            const pendingSync =
              isDone && (isLocalSetId(set!.id) || pendingActions.some((a) => a.type === "update" && a.setId === set!.id));

            return (
              <View
                key={draftKey}
                testID={`set-row-${row + 1}`}
                style={[styles.seriesRow, confirmed && { backgroundColor: "#34C75926" }]}>
                <View style={styles.seriesNumber}>
                  {pendingSync ? (
                    <Ionicons name="cloud-upload-outline" size={13} color={tokens.textTertiary} />
                  ) : (
                    <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{row + 1}</Text>
                  )}
                </View>

                <View style={[styles.valueBox, { backgroundColor: tokens.surfaceSecondary }]}>
                  <TextInput
                    testID="set-weight-input"
                    style={[styles.valueInput, { color: tokens.textPrimary }]}
                    placeholder={target?.targetLoadKg?.toString() ?? "—"}
                    placeholderTextColor={tokens.textTertiary}
                    keyboardType="decimal-pad"
                    editable={editable}
                    value={weightText}
                    onChangeText={(txt) => updateDraft("weight", txt)}
                  />
                  <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>kg</Text>
                </View>

                <View style={[styles.valueBox, { backgroundColor: tokens.surfaceSecondary }]}>
                  <TextInput
                    testID="set-value-input"
                    style={[styles.valueInput, { color: tokens.textPrimary }]}
                    placeholder={
                      (valueColumn === "reps" ? target?.targetReps : target?.targetDurationSeconds)?.toString() ?? "—"
                    }
                    placeholderTextColor={tokens.textTertiary}
                    keyboardType="number-pad"
                    editable={editable}
                    value={valueText}
                    onChangeText={(txt) => updateDraft("value", txt)}
                  />
                  <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
                    {valueColumn === "reps" ? t("session.reps").toLowerCase() : "sec."}
                  </Text>
                </View>

                <Pressable
                  testID="set-check-button"
                  disabled={!editable}
                  onPress={onPressCheck}
                  // Visual size stays the 36x36 the Figma spec wants, but the actual tap target grows
                  // by 10pt on every side ("les boutons sont trop durs à cliquer") - hitSlop only
                  // expands the touch-response area, it never affects layout or what's drawn.
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={[styles.completeButton, { backgroundColor: confirmed ? "#17371f" : tokens.surfaceSecondary }]}>
                  <Ionicons name="checkmark" size={16} color={confirmed ? "#34C759" : tokens.textTertiary} />
                </Pressable>
              </View>
            );
          })}

          {editable && (
            <Pressable onPress={() => setExtraRows((n) => n + 1)} style={styles.addSeriesRow} hitSlop={8}>
              <Ionicons name="add" size={16} color={tokens.textPrimary} />
              <Text style={{ color: tokens.textPrimary, fontSize: 13 }}>{t("session.addSet")}</Text>
            </Pressable>
          )}
        </>
      )}

      {videoUrl && (
        <ExerciseVideoModal
          visible={videoModalOpen}
          videoUrl={videoUrl}
          exerciseName={exercise.exerciseName}
          onClose={() => setVideoModalOpen(false)}
        />
      )}
    </View>
  );
}

/** The exercise's demo video, opened as a "thread" from tapping its thumbnail on the session card. */
function ExerciseVideoModal({
  visible,
  videoUrl,
  exerciseName,
  onClose,
}: {
  visible: boolean;
  videoUrl: string;
  exerciseName: string;
  onClose: () => void;
}) {
  const { tokens } = useTheme();
  const player = useVideoPlayer(videoUrl, (p) => {
    p.loop = true;
  });

  useEffect(() => {
    if (visible) player.play();
    else player.pause();
  }, [visible, player]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.videoModalOverlay}>
        <View style={[styles.videoModalCard, { backgroundColor: tokens.surface }]}>
          <View style={[styles.addExerciseModalHeader, { borderBottomColor: tokens.separator }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.title, flex: 1 }} numberOfLines={1}>
              {exerciseName}
            </Text>
            <Pressable onPress={onClose} hitSlop={8} style={[styles.modalCloseButton, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="close" size={18} color={tokens.textPrimary} />
            </Pressable>
          </View>
          <VideoView player={player} style={styles.videoPlayer} contentFit="contain" nativeControls />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  progressCard: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  progressHeading: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  progressTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  progressValue: { height: 6, borderRadius: 3 },
  exerciseCard: { borderRadius: radius.lg, padding: 14, gap: spacing.sm },
  exerciseCardHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  cardMenuButton: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  cardThumb: { width: 40, height: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  cardThumbImage: { width: "100%", height: "100%" },
  cardThumbPlayBadge: {
    position: "absolute",
    right: 2,
    bottom: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  videoModalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  videoModalCard: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingBottom: spacing.lg, overflow: "hidden" },
  videoPlayer: { width: "100%", aspectRatio: 16 / 9, backgroundColor: "#000000" },
  addExerciseRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.lg, padding: spacing.md },
  addExerciseIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  addExerciseModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalCloseButton: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  addExerciseSearchField: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 44,
    borderWidth: 1,
    borderRadius: radius.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  addExerciseSearchInput: { flex: 1, fontSize: 15 },
  addExerciseList: { padding: spacing.lg, gap: spacing.sm },
  exoRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, padding: spacing.sm, marginBottom: spacing.sm },
  exoRowPhoto: { width: 56, height: 56, borderRadius: radius.md, overflow: "hidden" },
  exoRowImage: { width: "100%", height: "100%" },
  exoCardPlaceholder: { alignItems: "center", justifyContent: "center" },
  columnLabels: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  columnLabel: { flex: 1, fontSize: 12, textAlign: "center" },
  seriesRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  seriesNumber: { width: 28, height: 36, alignItems: "center", justifyContent: "center" },
  valueBox: { flex: 1, height: 36, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  valueInput: { fontSize: 13, textAlign: "center", padding: 0, minWidth: 40 },
  completeButton: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  addSeriesRow: { flexDirection: "row", gap: 6, height: 32, alignItems: "center", justifyContent: "center" },
  cancelLink: { alignSelf: "center", paddingVertical: spacing.sm },
  actionBar: { flexDirection: "row", gap: 10, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  actionButton: { flex: 1, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
});
