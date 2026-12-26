import React, { useEffect, useRef, useState } from "react";
import { Animated, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { showAlert } from "@/utils/alert";
import { AppSwitch } from "@/components/AppSwitch";
import { socialService } from "@/services/socialService";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography, withAlpha } from "@/theme/tokens";
import { useDeviceInsets } from "@/components/TopBanners";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Button } from "@/components/Button";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ExerciseSummary, exerciseService } from "@/services/exerciseService";
import { CreateSetInput, SessionDetail, SessionExercise, SetEntry, sessionService } from "@/services/sessionService";
import { LastPerformanceSet, performanceService } from "@/services/performanceService";
import { formatEstimatedCalories } from "@/utils/calories";
import { WorkoutExercise, workoutService } from "@/services/workoutService";
import { useVideoPlayer, VideoView } from "expo-video";
import { useNetworkStatus } from "@/network/useNetworkStatus";
import { isLocalSetId, mergeSetsWithQueue, useOfflineQueueStore } from "@/sessions/offlineSetQueue";
import { useRestTimerStore } from "@/sessions/useRestTimerStore";
import { CelebrationOverlay } from "@/components/motion/CelebrationOverlay";
import { FONTE_KEY } from "@/services/fonteService";
import { SessionPhotoStep } from "@/sessions/SessionPhotoStep";
import { completedExerciseCount, externalVolumeKg, isRecordSession, plannedSetCount } from "@/sessions/sessionProgress";
import { sessionDoneColors, setRowColors } from "@/sessions/sessionColors";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import i18n from "@/i18n";
import { formatDecimal } from "@/utils/format";
import { exerciseDisplayName } from "@/i18n/catalogNames";
import { VIDEO_BACKDROP, scrim } from "@/theme/fixedColors";

/** mm:ss, or h:mm:ss once a session runs past an hour. */
function formatElapsed(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const sec = totalSeconds % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

interface FinishedSummary {
  workoutName: string;
  elapsedSeconds: number;
  sets: number;
  calories: string | null;
  /** GYM-237: external-load volume (kg), null without any set with a load (never shown as 0). */
  volumeKg?: number | null;
  /** GYM-237: what the « Nouveau record » lines are computed from. */
  startedAt?: string;
  exercises?: { exerciseId: string; exerciseCode: string; exerciseName: string }[];
  /** GYM-215: Fonte earned by this session, shown as « +10 Fonte »; nothing when 0 or unknown. */
  fonteEarned?: number | null;
}

/**
 * Live session (GYM-150, layout taken from Basic-Fit's session screen): the workout name and the
 * running time in the header, a "minimise" chevron that keeps the session running behind the
 * banner, and a cross that offers "Enregistrer et quitter" or "Abandonner". One exercise card is
 * open at a time with its set table (Série, Précédent, Kg, Reps, check); a validated row turns
 * into the positive color (GYM-237), and once the planned sets of an exercise are all validated the next one
 * opens by itself. No rest timer anymore (GYM-150). Saving, offline queue and set editing are
 * GymIo's own logic, unchanged.
 */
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
  const deviceInsets = useDeviceInsets();
  const queryClient = useQueryClient();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardOffsets = useRef<Record<number, number>>({});
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [finished, setFinished] = useState<FinishedSummary | null>(null);

  const detailQuery = useQuery({ queryKey: ["session", sessionId], queryFn: () => sessionService.getDetail(sessionId) });
  // The workout's planned sets/reps/load per exercise: each card pre-renders that many rows.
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
    onSuccess: (completed) => {
      // A timer left over from before GYM-150 must not ring after the session.
      useRestTimerStore.getState().skip();
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["streak"] });
      queryClient.invalidateQueries({ queryKey: FONTE_KEY });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const session = detailQuery.data;
      setFinished({
        workoutName: session?.workoutName ?? "",
        elapsedSeconds: session ? Math.max(0, Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000)) : 0,
        sets: session ? session.exercises.reduce((sum, e) => sum + e.sets.length, 0) : 0,
        calories: formatEstimatedCalories(session?.estimatedCalories),
        volumeKg: session ? externalVolumeKg(session.exercises) : null,
        startedAt: session?.startedAt,
        exercises: session
          ? session.exercises
              .filter((e) => e.sets.some((set) => set.repetitions != null && set.repetitions > 0))
              .map((e) => ({ exerciseId: e.exerciseId, exerciseCode: e.exerciseCode, exerciseName: e.exerciseName }))
          : [],
        fonteEarned: completed?.fonteEarned ?? null,
      });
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
    onSuccess: (updated) => {
      invalidate();
      setAddExerciseVisible(false);
      setAddExerciseQuery("");
      // Open the exercise that was just added.
      if (updated?.exercises) setExpandedIndex(updated.exercises.length - 1);
    },
  });
  // Only this session's own exercise slots: the workout it came from is never changed.
  const removeExerciseMutation = useMutation({
    mutationFn: (sessionExerciseId: string) => sessionService.removeExercise(sessionId, sessionExerciseId),
    onSuccess: invalidate,
  });

  const confirmRemoveExercise = (sessionExerciseId: string, exerciseName: string) => {
    showAlert(t("session.removeExerciseConfirmTitle"), t("session.removeExerciseConfirmMessage", { name: exerciseName }), [
      { text: t("workouts.back"), style: "cancel" },
      {
        text: t("session.removeExerciseConfirmAction"),
        style: "destructive",
        onPress: () => removeExerciseMutation.mutate(sessionExerciseId),
      },
    ]);
  };

  if (finished) {
    return <SessionFinishedFlow sessionId={sessionId} summary={finished} onDone={() => onComplete?.()} />;
  }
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
  // Progress counts the remaining SERIES over the whole session (planned rows, see the card).
  const totalPlannedSets = session.exercises.reduce((sum, e) => {
    const targetSets = targetByExerciseId.get(e.exerciseId)?.targetSets ?? 0;
    return sum + plannedSetCount(e.sets.length, targetSets);
  }, 0);
  const totalDoneSets = session.exercises.reduce((sum, e) => sum + e.sets.length, 0);
  const progressRatio = totalPlannedSets > 0 ? Math.min(1, totalDoneSets / totalPlannedSets) : 0;
  const sessionCalories = formatEstimatedCalories(session.estimatedCalories);

  const scrollToCard = (index: number) => {
    // After the cards re-layout (one closes, the next one opens).
    setTimeout(() => {
      const y = cardOffsets.current[index];
      if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.sm), animated: true });
    }, 260);
  };

  const openNextAfter = (index: number) => {
    const next = index + 1 < session.exercises.length ? index + 1 : null;
    setExpandedIndex(next);
    if (next != null) scrollToCard(next);
  };

  const askNothingSaved = () => {
    showAlert(t("session.nothingSavedTitle"), t("session.nothingSavedMessage"), [
      { text: t("session.keepGoing"), style: "cancel" },
      { text: t("session.discard"), style: "destructive", onPress: () => cancelMutation.mutate() },
    ]);
  };

  const finish = () => {
    if (totalDoneSets === 0) {
      askNothingSaved();
      return;
    }
    completeMutation.mutate();
  };

  const openExitMenu = () => {
    showAlert(session.workoutName, undefined, [
      { text: t("session.saveAndExit"), onPress: finish },
      {
        text: t("session.discard"),
        style: "destructive",
        onPress: () =>
          showAlert(t("session.discardConfirmTitle"), t("session.discardConfirmMessage"), [
            { text: t("common.cancel"), style: "cancel" },
            { text: t("session.discard"), style: "destructive", onPress: () => cancelMutation.mutate() },
          ]),
      },
      { text: t("session.keepGoing"), style: "cancel" },
    ]);
  };

  const subtitle = [inProgress ? formatElapsed(elapsedSeconds) : null, sessionCalories != null ? t("session.caloriesShort", { value: sessionCalories }) : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <View style={[styles.header, { backgroundColor: tokens.surface, borderBottomColor: tokens.separator, paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <Pressable
            testID="session-minimize"
            onPress={onBack}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("session.minimize")}
            style={[styles.headerButton, { backgroundColor: tokens.surfaceSecondary }]}>
            <Ionicons name="chevron-down" size={20} color={tokens.textPrimary} />
          </Pressable>
          <View style={styles.headerTitle}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }} numberOfLines={1} accessibilityRole="header">
              {session.workoutName}
            </Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption, fontVariant: ["tabular-nums"] }} numberOfLines={1}>
              {subtitle || t("session.headerTitle")}
            </Text>
          </View>
          {inProgress ? (
            <Pressable
              testID="session-exit"
              onPress={openExitMenu}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("session.exitMenu")}
              style={[styles.headerButton, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="close" size={20} color={tokens.textPrimary} />
            </Pressable>
          ) : (
            <View style={styles.headerButton} />
          )}
        </View>
        <View style={styles.progressRow}>
          <View style={[styles.progressTrack, { backgroundColor: tokens.surfaceSecondary }]}>
            <AnimatedProgressFill ratio={progressRatio} color={sessionDoneColors(tokens).progress} />
          </View>
          <Text style={{ color: tokens.textSecondary, ...typography.caption, fontVariant: ["tabular-nums"] }}>
            {t("session.exercisesProgressShort", { done: performedCount, total: totalCount })}
          </Text>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled">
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
                expanded={expandedIndex === index}
                onToggle={() => setExpandedIndex((current) => (current === index ? null : index))}
                onPlannedSetsDone={() => openNextAfter(index)}
                onChanged={invalidate}
                onRemove={() => confirmRemoveExercise(exercise.sessionExerciseId, exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName))}
              />
            </FadeSlideIn>
          </View>
        ))}

        {inProgress && (
          <Pressable
            onPress={() => setAddExerciseVisible(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.addExercise, { borderColor: tokens.separator }, pressed && styles.pressed]}>
            <Ionicons name="add" size={18} color={tokens.textPrimary} />
            <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600" }}>{t("session.addExerciseTitle")}</Text>
          </Pressable>
        )}
      </ScrollView>

      {inProgress && (
        <View style={[styles.actionBar, { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm }]}>
          <Button label={t("session.complete")} onPress={finish} loading={completeMutation.isPending} />
        </View>
      )}

      <Modal visible={addExerciseVisible} animationType="slide" onRequestClose={() => setAddExerciseVisible(false)}>
        <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: deviceInsets.top }}>
          <View style={[styles.modalHeader, { borderBottomColor: tokens.separator }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.title }}>{t("session.addExerciseTitle")}</Text>
            <Pressable
              onPress={() => setAddExerciseVisible(false)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              style={[styles.modalClose, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="close" size={18} color={tokens.textPrimary} />
            </Pressable>
          </View>
          <Text style={[styles.modalHint, { color: tokens.textSecondary }]}>{t("session.addExerciseSubtitle")}</Text>

          <View style={[styles.searchField, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
            <Ionicons name="search" size={16} color={tokens.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: tokens.textPrimary }]}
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
            contentContainerStyle={styles.searchList}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }: { item: ExerciseSummary }) => (
              <Pressable
                onPress={() => addExerciseMutation.mutate(item.id)}
                disabled={addExerciseMutation.isPending}
                style={({ pressed }) => [styles.exoRow, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
                <View style={[styles.exoPhoto, { backgroundColor: tokens.surfaceSecondary }]}>
                  {item.photoUrl ? (
                    <Image source={{ uri: item.photoUrl }} style={styles.fill} resizeMode="cover" />
                  ) : (
                    <Ionicons name="barbell-outline" size={22} color={tokens.textTertiary} />
                  )}
                </View>
                <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500", flex: 1 }}>
                  {exerciseDisplayName(item.code, item.name)}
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

/**
 * GYM-167: share the session just finished in the followers' feed or not. The backend already
 * applied the default from Profil when completing it; this switch starts from the same default
 * and changes only this session.
 */
function ShareSessionToggle({ sessionId }: { sessionId: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const settingsQuery = useQuery({ queryKey: ["public-profile-settings"], queryFn: socialService.getSettings });
  const [shared, setShared] = useState<boolean | null>(null);
  const value = shared ?? settingsQuery.data?.shareSessionsByDefault ?? false;
  const sharingMutation = useMutation({
    mutationFn: (next: boolean) => socialService.setSessionSharing(sessionId, next),
    onSuccess: (result) => setShared(result.shared),
    onError: () => {
      setShared(null);
      showAlert(t("social.shareError"));
    },
  });

  if (!settingsQuery.data) return null;
  return (
    <View style={styles.shareRow}>
      <Text style={{ color: tokens.textPrimary, ...typography.callout, flex: 1 }}>{t("social.shareThisSession")}</Text>
      <AppSwitch
        testID="session-finished-share"
        value={value}
        disabled={sharingMutation.isPending}
        onValueChange={(next) => {
          setShared(next);
          sharingMutation.mutate(next);
        }}
        accessibilityLabel={t("social.shareThisSession")}
      />
    </View>
  );
}

/**
 * GYM-209: the celebration plays once per finished session, then GYM-208's optional photo, then
 * the recap (with the photo when one was kept).
 */
export function SessionFinishedFlow(props: Omit<React.ComponentProps<typeof SessionFinishedView>, "photoUrl">) {
  const [stage, setStage] = useState<"celebration" | "photo" | "recap">("celebration");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  if (stage === "celebration") return <CelebrationOverlay onDone={() => setStage("photo")} />;
  if (stage === "photo") {
    return (
      <SessionPhotoStep
        sessionId={props.sessionId}
        onDone={(url) => {
          setPhotoUrl(url);
          setStage("recap");
        }}
      />
    );
  }
  return <SessionFinishedView {...props} photoUrl={photoUrl} />;
}

/** Basic-Fit's "Well done" screen, in GymIo's colors: what was done, then back to the list. */
function SessionFinishedView({
  sessionId,
  summary,
  photoUrl,
  onDone,
}: {
  sessionId: string;
  summary: FinishedSummary;
  /** GYM-208: the photo kept at the end of the session, shown in place of the trophy. */
  photoUrl: string | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const appear = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  // GYM-237: the figures count up from 0 once the recap is shown (CountUpNumber counts from a
  // placeholder; with Réduire les animations it shows the final value at once).
  const [counted, setCounted] = useState(false);

  useEffect(() => {
    setCounted(true);
    if (reducedMotion) return;
    Animated.spring(appear, { toValue: 1, damping: 14, stiffness: 160, useNativeDriver: true }).start();
  }, [appear, reducedMotion]);

  // GYM-237: « Nouveau record » for each exercise whose estimated 1RM beat every earlier session.
  const exercises = summary.exercises ?? [];
  const progressionQueries = useQueries({
    queries: exercises.map((exercise) => ({
      queryKey: ["performance", "progression", exercise.exerciseId, "ESTIMATED_ONE_REP_MAX_KG", "ALL"],
      queryFn: () => performanceService.getProgression(exercise.exerciseId, "ESTIMATED_ONE_REP_MAX_KG", "ALL"),
      enabled: !!summary.startedAt,
    })),
  });
  const records = exercises.filter((_, index) => {
    const points = progressionQueries[index]?.data;
    return !!points && !!summary.startedAt && isRecordSession(points, summary.startedAt);
  });

  const scale = appear.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const stats = [
    {
      key: "duration",
      icon: "time-outline" as const,
      value: summary.elapsedSeconds as number | string,
      format: formatElapsed,
      label: t("session.duration"),
    },
    { key: "sets", icon: "layers-outline" as const, value: summary.sets as number | string, format: undefined, label: t("session.setsDone", { count: summary.sets }) },
    ...(summary.volumeKg != null
      ? [
          {
            key: "volume",
            icon: "barbell-outline" as const,
            value: summary.volumeKg as number | string,
            format: (n: number) => t("progress.volumeValue", { value: formatDecimal(Math.round(n)) }),
            label: t("social.feedVolume"),
          },
        ]
      : []),
    ...(summary.calories != null
      ? [{ key: "calories", icon: "flame-outline" as const, value: summary.calories as number | string, format: undefined, label: t("session.kcal") }]
      : []),
  ];

  return (
    <View
      testID="session-finished"
      style={[styles.finished, { backgroundColor: tokens.background, paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.lg }]}>
      <View style={styles.finishedCenter}>
        <Animated.View style={[styles.trophy, { borderColor: tokens.positive, opacity: appear, transform: [{ scale }] }]}>
          {photoUrl ? (
            <Image testID="session-finished-photo" source={{ uri: photoUrl }} style={styles.finishedPhoto} accessibilityLabel={t("session.photo.previewLabel")} />
          ) : (
            <Ionicons name="trophy-outline" size={56} color={tokens.positive} />
          )}
        </Animated.View>
        <Text style={[styles.finishedTitle, { color: tokens.textPrimary }]} accessibilityRole="header">
          {t("session.finishedTitle")}
        </Text>
        <Text style={{ color: tokens.textSecondary, ...typography.callout, textAlign: "center" }}>
          {t("session.finishedSubtitle", { name: summary.workoutName })}
        </Text>
        <View style={styles.finishedStats}>
          {stats.map((stat, index) => (
            <View key={stat.key} testID={`session-finished-stat-${stat.key}`} style={styles.finishedStat}>
              <Ionicons name={stat.icon} size={20} color={tokens.categorical[index % tokens.categorical.length]} />
              {typeof stat.value === "number" ? (
                <CountUpNumber value={counted ? stat.value : null} format={stat.format} style={{ color: tokens.textPrimary, ...typography.headline }} />
              ) : (
                <Text style={{ color: tokens.textPrimary, ...typography.headline, fontVariant: ["tabular-nums"] }}>{stat.value}</Text>
              )}
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{stat.label}</Text>
            </View>
          ))}
        </View>
        {summary.fonteEarned != null && summary.fonteEarned > 0 && (
          <View
            testID="session-finished-fonte"
            accessible
            accessibilityLabel={t("fonte.earnedLabel", { count: summary.fonteEarned })}
            style={[styles.fontePill, { backgroundColor: tokens.accentSubtle }]}>
            <Ionicons name="barbell" size={16} color={tokens.textPrimary} />
            <Text style={{ color: tokens.textPrimary, ...typography.headline, fontVariant: ["tabular-nums"] }}>
              {t("fonte.earned", { count: summary.fonteEarned })}
            </Text>
          </View>
        )}
        {records.length > 0 && (
          <View testID="session-finished-records" style={styles.finishedRecords}>
            {records.map((exercise) => (
              <View key={exercise.exerciseId} style={[styles.recordRow, { backgroundColor: withAlpha(tokens.positive, 0.14) }]}>
                <Ionicons name="trophy" size={16} color={tokens.positive} />
                <Text style={{ color: tokens.textPrimary, ...typography.callout, flexShrink: 1 }}>
                  {t("session.newRecord", { name: exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName) })}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
      <ShareSessionToggle sessionId={sessionId} />
      <Pressable
        testID="session-finished-done"
        onPress={onDone}
        accessibilityRole="button"
        style={({ pressed }) => [styles.finishedButton, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
        <Text style={{ color: tokens.onAccent, ...typography.headline }}>{t("session.finishedDone")}</Text>
      </Pressable>
    </View>
  );
}

// Temporary id of a set shown before the server answered (optimistic update). Not the offline
// queue's "local-" ids: those are real pending writes, these only live until the refetch.
const OPTIMISTIC_SET_PREFIX = "optimistic-";

/** GYM-237: progress bar of the session, sliding to its new width (instant with Réduire les animations). */
function AnimatedProgressFill({ ratio, color }: { ratio: number; color: string }) {
  const reducedMotion = useReducedMotion();
  const value = useRef(new Animated.Value(ratio)).current;
  useEffect(() => {
    if (reducedMotion) {
      value.setValue(ratio);
      return;
    }
    Animated.timing(value, { toValue: ratio, duration: 320, useNativeDriver: false }).start();
  }, [ratio, reducedMotion, value]);
  const width = value.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"], extrapolate: "clamp" });
  return <Animated.View testID="session-progress-fill" style={[styles.progressValue, { backgroundColor: color, width }]} />;
}

/** GYM-237: light positive fill of a validated set, sweeping in from the left. */
function ValidatedRowFill({ active, color }: { active: boolean; color: string }) {
  const reducedMotion = useReducedMotion();
  const value = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) {
      value.setValue(active ? 1 : 0);
      return;
    }
    Animated.timing(value, { toValue: active ? 1 : 0, duration: active ? 260 : 160, useNativeDriver: false }).start();
  }, [active, reducedMotion, value]);
  const width = value.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  return (
    <Animated.View
      testID={active ? "set-row-fill-active" : "set-row-fill"}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: color, width }]}
    />
  );
}

/** GYM-237: positive check over the thumbnail of a finished exercise, with a small pop when it appears. */
function ExerciseDoneBadge({ animate }: { animate: boolean }) {
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const colors = sessionDoneColors(tokens);
  const scale = useRef(new Animated.Value(animate && !reducedMotion ? 0.6 : 1)).current;
  useEffect(() => {
    if (!animate || reducedMotion) return;
    Animated.spring(scale, { toValue: 1, damping: 9, stiffness: 260, useNativeDriver: true }).start();
  }, [animate, reducedMotion, scale]);
  return (
    <Animated.View
      testID="exercise-done-badge"
      style={[styles.thumbBadge, styles.thumbDone, { backgroundColor: colors.doneBadge, transform: [{ scale }] }]}>
      <Ionicons name="checkmark" size={20} color={colors.doneIcon} />
    </Animated.View>
  );
}

// A set's value as typed text ("" means none).
function parseSetNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed.replace(",", "."));
  return Number.isNaN(n) ? null : n;
}

/** "8 × 30 kg", "45 s" or "12" for the Précédent column. */
function formatPreviousSet(set: LastPerformanceSet | undefined, column: "reps" | "duration"): string {
  if (!set) return "-";
  const value = column === "reps" ? set.repetitions : set.durationSeconds;
  if (value == null && set.externalLoadKg == null) return "-";
  const main = value == null ? "-" : column === "reps" ? String(value) : `${value} ${i18n.t("units.second")}`;
  return set.externalLoadKg ? `${main} × ${formatDecimal(set.externalLoadKg)} ${i18n.t("units.kg")}` : main;
}

function SessionExerciseCard({
  sessionId,
  exercise,
  target,
  editable,
  expanded,
  onToggle,
  onPlannedSetsDone,
  onChanged,
  onRemove,
}: {
  sessionId: string;
  exercise: SessionExercise;
  target: WorkoutExercise | undefined;
  editable: boolean;
  expanded: boolean;
  onToggle: () => void;
  onPlannedSetsDone: () => void;
  onChanged: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const { isOffline } = useNetworkStatus();
  const pendingActions = useOfflineQueueStore((s) => s.actions);
  const enqueueCreate = useOfflineQueueStore((s) => s.enqueueCreate);
  const patchOrEnqueueUpdate = useOfflineQueueStore((s) => s.patchOrEnqueueUpdate);
  const removeOrEnqueueDelete = useOfflineQueueStore((s) => s.removeOrEnqueueDelete);
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  const exerciseDetailQuery = useQuery({
    queryKey: ["exercise", exercise.exerciseId],
    queryFn: () => exerciseService.getDetail(exercise.exerciseId),
  });
  const lastPerformanceQuery = useQuery({
    queryKey: ["performance", "last", exercise.exerciseId],
    queryFn: () => performanceService.getLastPerformance(exercise.exerciseId),
    staleTime: 5 * 60 * 1000,
  });

  const profiles = exerciseDetailQuery.data?.measurementProfiles ?? [];
  const repsAllowed = profiles.includes("BODYWEIGHT_REPS") || profiles.includes("WEIGHTED_REPS");
  const durationAllowed = profiles.includes("TIME") || profiles.includes("WEIGHTED_TIME");
  // Basic-Fit's Temps / Reps switch, only when the exercise can be measured both ways.
  const [chosenColumn, setChosenColumn] = useState<"reps" | "duration" | null>(null);
  const derivedColumn: "reps" | "duration" = durationAllowed && !repsAllowed ? "duration" : "reps";
  const valueColumn = repsAllowed && durationAllowed ? (chosenColumn ?? derivedColumn) : derivedColumn;
  const videoUrl = exerciseDetailQuery.data?.videoUrl ?? null;

  // Sets merged with whatever is still queued offline, so a set logged without network shows now.
  const mergedSets = mergeSetsWithQueue(exercise.sets, pendingActions, exercise.sessionExerciseId);
  const sortedSets = [...mergedSets].sort((a, b) => a.orderIndex - b.orderIndex);
  // GYM-157: no Kg column for an exercise done without load (body weight or time only), unless a set
  // already has one. Shown while the exercise is still loading, so the table does not jump.
  const loadAllowed =
    !exerciseDetailQuery.data ||
    profiles.includes("WEIGHTED_REPS") ||
    profiles.includes("WEIGHTED_TIME") ||
    sortedSets.some((s) => s.externalLoadKg != null);

  const targetSets = target?.targetSets ?? 0;
  const minRows = targetSets > 0 ? targetSets : 1;
  // Rows added or removed by hand on top of the plan ("Ajouter / Retirer une série").
  const [rowDelta, setRowDelta] = useState(0);
  const plannedRows = editable ? Math.max(sortedSets.length, 1, minRows + rowDelta) : sortedSets.length;
  const canRemoveRow = editable && plannedRows > Math.max(sortedSets.length, 1);
  const allPlannedDone = sortedSets.length > 0 && sortedSets.length >= Math.max(minRows + rowDelta, 1);
  // GYM-237: the « done » check pops only when the exercise gets finished, not when an already
  // finished one is shown again.
  const doneAtMount = useRef(allPlannedDone).current;

  // Validating a set is instant: the cached session is patched right away (optimistic update) and
  // the row turns to its validated color on the tap, instead of after the server round trip and
  // the refetch (~1 s on Render). On error the cache goes back to what it was; in every case the
  // session is refetched afterwards so the real ids and values replace the temporary ones.
  const sessionKey = ["session", sessionId];
  const patchSets = (update: (sets: SetEntry[]) => SetEntry[]) =>
    queryClient.setQueryData<SessionDetail>(sessionKey, (current) =>
      current
        ? {
            ...current,
            exercises: current.exercises.map((e) =>
              e.sessionExerciseId === exercise.sessionExerciseId ? { ...e, sets: update(e.sets) } : e,
            ),
          }
        : current,
    );
  const snapshot = async () => {
    await queryClient.cancelQueries({ queryKey: sessionKey });
    return { previous: queryClient.getQueryData<SessionDetail>(sessionKey) };
  };
  const rollback = (context: { previous?: SessionDetail } | undefined) => {
    if (context?.previous) queryClient.setQueryData(sessionKey, context.previous);
  };

  const createSetMutation = useMutation({
    mutationFn: (input: CreateSetInput) => sessionService.createSet(sessionId, exercise.sessionExerciseId, input),
    onMutate: async (input) => {
      const context = await snapshot();
      const tempId = `${OPTIMISTIC_SET_PREFIX}${Date.now()}`;
      patchSets((sets) => [
        ...sets,
        {
          id: tempId,
          orderIndex: sets.length > 0 ? Math.max(...sets.map((s) => s.orderIndex)) + 1 : 0,
          performedAt: new Date().toISOString(),
          repetitions: input.repetitions ?? null,
          durationSeconds: input.durationSeconds ?? null,
          externalLoadKg: input.externalLoadKg ?? null,
          bodyWeightAtSetKg: null,
          estimatedTotalLoadKg: null,
          notes: null,
          equipment: null,
          equipmentCount: null,
        },
      ]);
      return { ...context, tempId };
    },
    // The real set replaces the temporary one as soon as the server answers, before the refetch,
    // so it can be edited or removed straight away.
    onSuccess: (created, _input, context) => {
      if (context?.tempId) patchSets((sets) => sets.map((s) => (s.id === context.tempId ? created : s)));
    },
    onError: (_error, _input, context) => rollback(context),
    onSettled: onChanged,
  });
  // Re-validating an edited set updates the same set instead of creating a duplicate.
  const updateSetMutation = useMutation({
    mutationFn: ({ setId, input }: { setId: string; input: CreateSetInput }) => sessionService.updateSet(setId, input),
    onMutate: async ({ setId, input }) => {
      const context = await snapshot();
      patchSets((sets) =>
        sets.map((s) =>
          s.id === setId
            ? {
                ...s,
                repetitions: input.repetitions ?? null,
                durationSeconds: input.durationSeconds ?? null,
                externalLoadKg: input.externalLoadKg ?? null,
              }
            : s,
        ),
      );
      return context;
    },
    onError: (_error, _input, context) => rollback(context),
    onSettled: onChanged,
  });
  const deleteSetMutation = useMutation({
    mutationFn: (setId: string) => sessionService.deleteSet(setId),
    onMutate: async (setId) => {
      const context = await snapshot();
      patchSets((sets) => sets.filter((s) => s.id !== setId));
      return context;
    },
    onError: (_error, _input, context) => rollback(context),
    onSettled: onChanged,
  });

  const [drafts, setDrafts] = useState<Record<string, { weight: string; value: string }>>({});
  const previousSets = lastPerformanceQuery.data?.sets ?? [];

  const muscleLine = profiles.length > 0 ? t(valueColumn === "reps" ? "session.exerciseMetaRepsNoCount" : "session.exerciseMetaDurationNoCount") : "";
  const metaLabel = targetSets ? `${t("workouts.metaSets", { count: targetSets })} · ${muscleLine}` : muscleLine;

  return (
    <View testID={`session-exercise-${exercise.exerciseCode}`} style={[styles.card, { backgroundColor: tokens.surface }]}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded }} style={styles.cardHeading}>
        <Pressable
          onPress={() => videoUrl && setVideoModalOpen(true)}
          disabled={!videoUrl}
          hitSlop={4}
          accessibilityLabel={videoUrl ? t("session.watchVideo", { name: exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName) }) : undefined}
          style={[styles.thumb, { backgroundColor: tokens.surfaceSecondary }]}>
          {exerciseDetailQuery.data?.photoUrl ? (
            <Image source={{ uri: exerciseDetailQuery.data.photoUrl }} style={styles.fill} resizeMode="cover" />
          ) : (
            <Ionicons name="barbell-outline" size={18} color={tokens.textTertiary} />
          )}
          {allPlannedDone ? (
            <ExerciseDoneBadge animate={!doneAtMount} />
          ) : (
            videoUrl && (
              <View style={[styles.thumbBadge, { backgroundColor: tokens.textPrimary }]}>
                <Ionicons name="play" size={9} color={tokens.groupedBackground} />
              </View>
            )
          )}
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: tokens.textPrimary, ...typography.headline }} numberOfLines={2}>
            {exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName)}
          </Text>
          {metaLabel !== "" && (
            <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
              {metaLabel}
            </Text>
          )}
        </View>
        {editable && (
          <Pressable
            onPress={onRemove}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("session.removeExercise")}
            style={styles.cardMenu}>
            <Ionicons name="ellipsis-horizontal" size={18} color={tokens.textSecondary} />
          </Pressable>
        )}
      </Pressable>

      {expanded && (
        <View style={{ gap: spacing.sm }}>
          {repsAllowed && durationAllowed && editable && (
            <View style={[styles.modeSwitch, { backgroundColor: tokens.surfaceSecondary }]}>
              {(["duration", "reps"] as const).map((column) => {
                const selected = valueColumn === column;
                return (
                  <Pressable
                    key={column}
                    onPress={() => setChosenColumn(column)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    style={[styles.modeOption, selected && { backgroundColor: tokens.accent }]}>
                    <Text style={{ color: selected ? tokens.onAccent : tokens.textSecondary, fontSize: 13, fontWeight: "600" }}>
                      {t(column === "reps" ? "session.modeReps" : "session.modeTime")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <View style={styles.tableHead}>
            <Text style={[styles.colSet, styles.headText, { color: tokens.textSecondary }]}>{t("session.setColumn")}</Text>
            <Text style={[styles.colPrevious, styles.headText, { color: tokens.textSecondary }]}>{t("session.previousColumn")}</Text>
            {loadAllowed && (
              <Text style={[styles.colValue, styles.headText, { color: tokens.textSecondary }]}>{t("session.kgColumn")}</Text>
            )}
            <Text style={[styles.colValue, styles.headText, { color: tokens.textSecondary }]}>
              {valueColumn === "reps" ? t("session.repsColumn") : t("session.durationColumn")}
            </Text>
            <View style={styles.colCheck} />
          </View>

          {Array.from({ length: plannedRows }).map((_, row) => {
            const set = sortedSets[row];
            const isDone = !!set;
            const draftKey = set ? set.id : `new-${row}`;
            const rawDraft = drafts[draftKey];
            const savedValue = set ? (valueColumn === "reps" ? set.repetitions : set.durationSeconds) : null;
            const weightText = rawDraft !== undefined ? rawDraft.weight : set?.externalLoadKg != null ? String(set.externalLoadKg) : "";
            const valueText = rawDraft !== undefined ? rawDraft.value : savedValue != null ? String(savedValue) : "";
            // Compared as numbers, so "68" retyped as "68,0" is not seen as an edit.
            const dirty =
              isDone && set != null && (parseSetNumber(weightText) !== (set.externalLoadKg ?? null) || parseSetNumber(valueText) !== savedValue);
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
              // A set still waiting for the server's id: ignore the tap until the refetch lands.
              if (set && set.id.startsWith(OPTIMISTIC_SET_PREFIX)) return;
              // Offline: never call the API, queue it (offlineSetQueue.ts) and show it right away.
              if (!isDone) {
                // An empty set is a valid, deliberate set: it counts for zero.
                if (isOffline) {
                  enqueueCreate(sessionId, exercise.sessionExerciseId, buildInput());
                } else {
                  createSetMutation.mutate(buildInput());
                }
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                // Last planned set validated: the next exercise opens (Basic-Fit flow).
                if (sortedSets.length + 1 >= plannedRows) onPlannedSetsDone();
              } else if (dirty) {
                if (isOffline || isLocalSetId(set!.id)) {
                  patchOrEnqueueUpdate(set!.id, sessionId, buildInput());
                } else {
                  updateSetMutation.mutate({ setId: set!.id, input: buildInput() });
                }
              } else if (isOffline || isLocalSetId(set!.id)) {
                removeOrEnqueueDelete(set!.id, sessionId);
              } else {
                deleteSetMutation.mutate(set!.id);
              }
            };

            // Still waiting for the next reconnect: a small cloud instead of the number.
            const pendingSync =
              isDone && (isLocalSetId(set!.id) || pendingActions.some((a) => a.type === "update" && a.setId === set!.id));
            const rowColors = setRowColors(confirmed, tokens);
            const textColor = rowColors.text;
            const boxColor = rowColors.box;
            const previousText = formatPreviousSet(previousSets[row], valueColumn);

            return (
              <View
                key={draftKey}
                testID={`set-row-${row + 1}`}
                style={styles.setRow}>
                <ValidatedRowFill active={confirmed} color={rowColors.fill} />
                <View style={styles.colSet}>
                  {pendingSync ? (
                    <Ionicons name="cloud-upload-outline" size={13} color={tokens.textTertiary} />
                  ) : (
                    <Text style={{ color: rowColors.secondaryText, fontSize: 13, fontWeight: "600" }}>{row + 1}</Text>
                  )}
                </View>
                <Text
                  style={[styles.colPrevious, styles.previousText, { color: rowColors.secondaryText }]}
                  numberOfLines={2}>
                  {previousText}
                </Text>
                {loadAllowed && (
                  <View style={[styles.colValue, styles.valueBox, { backgroundColor: boxColor }]}>
                    <TextInput
                      testID="set-weight-input"
                      style={[styles.valueInput, { color: textColor }]}
                      placeholder={target?.targetLoadKg?.toString() ?? "0"}
                      placeholderTextColor={rowColors.placeholder}
                      keyboardType="decimal-pad"
                      editable={editable}
                      value={weightText}
                      onChangeText={(txt) => updateDraft("weight", txt)}
                      accessibilityLabel={t("session.weightInputLabel", { index: row + 1 })}
                    />
                  </View>
                )}
                <View style={[styles.colValue, styles.valueBox, { backgroundColor: boxColor }]}>
                  <TextInput
                    testID="set-value-input"
                    style={[styles.valueInput, { color: textColor }]}
                    placeholder={(valueColumn === "reps" ? target?.targetReps : target?.targetDurationSeconds)?.toString() ?? "0"}
                    placeholderTextColor={rowColors.placeholder}
                    keyboardType="number-pad"
                    editable={editable}
                    value={valueText}
                    onChangeText={(txt) => updateDraft("value", txt)}
                    accessibilityLabel={t(valueColumn === "reps" ? "session.repsInputLabel" : "session.durationInputLabel", { index: row + 1 })}
                  />
                </View>
                <Pressable
                  testID="set-check-button"
                  disabled={!editable}
                  onPress={onPressCheck}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel={t(confirmed ? "session.setValidated" : "session.validateSet", { index: row + 1 })}
                  style={[styles.colCheck, styles.check, { backgroundColor: rowColors.checkBackground }]}>
                  <Ionicons name="checkmark" size={16} color={rowColors.checkIcon} />
                </Pressable>
              </View>
            );
          })}

          {editable && (
            <View style={styles.rowActions}>
              <Pressable
                onPress={() => setRowDelta(plannedRows + 1 - minRows)}
                hitSlop={8}
                accessibilityRole="button"
                style={styles.rowAction}>
                <Ionicons name="add" size={16} color={tokens.textPrimary} />
                <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "500" }}>{t("session.addSet")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (!canRemoveRow) return;
                  setDrafts((current) => {
                    const next = { ...current };
                    delete next[`new-${plannedRows - 1}`];
                    return next;
                  });
                  setRowDelta(plannedRows - 1 - minRows);
                }}
                disabled={!canRemoveRow}
                hitSlop={8}
                accessibilityRole="button"
                style={[styles.rowAction, !canRemoveRow && styles.disabled]}>
                <Ionicons name="remove" size={16} color={tokens.textPrimary} />
                <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "500" }}>{t("session.removeSet")}</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {videoUrl && (
        <ExerciseVideoModal
          visible={videoModalOpen}
          videoUrl={videoUrl}
          exerciseName={exerciseDisplayName(exercise.exerciseCode, exercise.exerciseName)}
          onClose={() => setVideoModalOpen(false)}
        />
      )}
    </View>
  );
}

/** The exercise's demo video, opened from its thumbnail. */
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
  const { t } = useTranslation();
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
      <View style={styles.videoOverlay}>
        <View style={[styles.videoCard, { backgroundColor: tokens.surface }]}>
          <View style={[styles.modalHeader, { borderBottomColor: tokens.separator, paddingTop: spacing.md }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.title, flex: 1 }} numberOfLines={1}>
              {exerciseName}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              style={[styles.modalClose, { backgroundColor: tokens.surfaceSecondary }]}>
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
  fontePill: { flexDirection: "row", alignItems: "center", gap: spacing.xs, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, alignSelf: "center" },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.35 },
  fill: { width: "100%", height: "100%" },
  header: { borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  headerRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56 },
  headerButton: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, alignItems: "center", gap: 1 },
  progressRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  progressTrack: { flex: 1, height: 4, borderRadius: radius.pill, overflow: "hidden" },
  progressValue: { height: 4, borderRadius: radius.pill },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  cardMenu: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  thumb: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  thumbBadge: { position: "absolute", right: 2, bottom: 2, width: 14, height: 14, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  thumbDone: { right: 0, bottom: 0, top: 0, left: 0, width: undefined, height: undefined, borderRadius: 0, opacity: 0.92 },
  modeSwitch: { flexDirection: "row", alignSelf: "flex-start", borderRadius: radius.pill, padding: 3, gap: 2 },
  modeOption: { paddingHorizontal: spacing.md, minHeight: 30, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  tableHead: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.xs },
  headText: { fontSize: 12, fontWeight: "600", textAlign: "center" },
  setRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs, borderRadius: radius.md, paddingHorizontal: spacing.xs, paddingVertical: 6, overflow: "hidden" },
  colSet: { width: 28, alignItems: "center", justifyContent: "center" },
  colPrevious: { flex: 1.3 },
  colValue: { flex: 1 },
  colCheck: { width: 36 },
  previousText: { fontSize: 12, textAlign: "center", fontVariant: ["tabular-nums"] },
  valueBox: { height: 38, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  valueInput: { fontSize: 15, fontWeight: "600", textAlign: "center", padding: 0, minWidth: 36, fontVariant: ["tabular-nums"] },
  check: { height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  rowActions: { flexDirection: "row", justifyContent: "space-between" },
  rowAction: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: spacing.xs },
  addExercise: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: 52,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  actionBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalHint: { ...typography.caption, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  modalClose: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  searchField: {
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
  searchInput: { flex: 1, fontSize: 15 },
  searchList: { padding: spacing.lg, gap: spacing.sm },
  exoRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, padding: spacing.sm },
  exoPhoto: { width: 56, height: 56, borderRadius: radius.md, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  videoOverlay: { flex: 1, backgroundColor: scrim(0.6), justifyContent: "flex-end" },
  videoCard: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingBottom: spacing.lg, overflow: "hidden" },
  videoPlayer: { width: "100%", aspectRatio: 16 / 9, backgroundColor: VIDEO_BACKDROP },
  finished: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: "space-between" },
  finishedCenter: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  trophy: { width: 120, height: 120, borderRadius: 60, borderWidth: 3, alignItems: "center", justifyContent: "center", marginBottom: spacing.md, overflow: "hidden" },
  finishedPhoto: { width: "100%", height: "100%" },
  finishedTitle: { fontSize: 34, fontWeight: "800", textAlign: "center" },
  finishedStats: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: spacing.xl, rowGap: spacing.md, marginTop: spacing.xl },
  finishedStat: { alignItems: "center", gap: 4 },
  finishedRecords: { alignSelf: "stretch", gap: spacing.xs, marginTop: spacing.lg },
  recordRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  shareRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, marginBottom: spacing.md },
  finishedButton: { minHeight: 52, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
