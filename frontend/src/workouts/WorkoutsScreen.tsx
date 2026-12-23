import React, { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useNavigation, useRoute } from "@react-navigation/native";
import { showAlert } from "@/utils/alert";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { FLOATING_TAB_BAR_HEIGHT } from "@/components/FloatingTabBar";
import { LoadingFallback } from "@/components/LoadingFallback";
import { ScreenTransition } from "@/components/ScreenTransition";
import { WorkoutListSkeleton } from "@/components/ScreenSkeletons";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Button } from "@/components/Button";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { SegmentedControl } from "@/components/SegmentedControl";
import { TabSwitchTransition } from "@/components/motion/TabSwitchTransition";
import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton, useHeaderScrollVisibility } from "@/components/ProfileHeaderButton";
import { IntelligenceGlow } from "@/components/motion/IntelligenceGlow";
import { sessionService } from "@/services/sessionService";
import { ApiError } from "@/services/apiClient";
import { WorkoutSummary, workoutService } from "@/services/workoutService";
import { SessionScreen } from "@/sessions/SessionScreen";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { WorkoutBuilderScreen } from "./WorkoutBuilderScreen";
import { WorkoutDetailView } from "./WorkoutDetailView";
import { WorkoutExamplesList } from "./WorkoutExamplesList";
import { WorkoutForm } from "./WorkoutForm";
import { workoutMetaLine } from "./workoutFormat";
import { WorkoutsIntent, WorkoutsSection, sectionForIntent, workoutsSectionOptions } from "./workoutsSections";
import { ExercisesScreen } from "@/exercises/ExercisesScreen";
import { WEEKLY_PROGRESS_KEY } from "@/performance/progress/ProgressView";

type Mode = "list" | "detail" | "edit" | "session" | "builder";
export type { WorkoutsIntent } from "./workoutsSections";

const FOOTER_BUTTON_HEIGHT = 48;

/**
 * Workouts tab (GYM-150, layout taken from Basic-Fit's "Workout log"): three sections on top, "Mes
 * workouts" (one compact row per workout, "…" for the actions), "Tout prêts" (ready-made workouts
 * added in one tap) and, since GYM-205, "Exercices" (the former Exercices tab), and the two
 * creation actions pinned at the bottom above the tab bar on the first two. Tapping
 * a workout opens its sheet (WorkoutDetailView), where "Commencer" starts the session.
 *
 * The session, the builder, the sheet and the form are local modes of this screen rather than
 * routes: the in-progress banner and Home's first-launch card reach them through route params.
 */
export function WorkoutsScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  // Called before the early returns below so the hook order stays stable across modes.
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<any>();
  const { onScroll: onHeaderScroll, hideProgress, scrolled } = useHeaderScrollVisibility();
  const [mode, setMode] = useState<Mode>("list");
  const [listTab, setListTab] = useState<WorkoutsSection>("mine");
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string | null>(null);
  // GYM-242: a ready-made workout opened from Home's carousel, shown unfolded in "Tout prêts".
  const [openExample, setOpenExample] = useState<{ key: string } | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [startAnimationVisible, setStartAnimationVisible] = useState(false);
  const tabChosen = useRef(false);

  // The floating tab bar and the swipe between tabs only belong to the list. Re-applied when the
  // section changes: the Exercices section sets these options itself (detail, 3D body).
  useEffect(() => {
    navigation.setOptions({
      tabBarStyle: mode === "list" ? undefined : { display: "none" },
      swipeEnabled: mode === "list",
    });
  }, [mode, listTab, navigation]);

  const workoutsQuery = useQuery({ queryKey: ["workouts"], queryFn: workoutService.list });
  const workouts = workoutsQuery.data?.content;

  // GYM-149: a brand-new user lands on the ready-made workouts instead of an empty list.
  useEffect(() => {
    if (tabChosen.current || !workouts) return;
    tabChosen.current = true;
    if (workouts.length === 0) setListTab("examples");
  }, [workouts]);

  const startWorkoutForm = () => {
    setSelectedWorkoutId(null);
    setMode("edit");
  };

  // The in-progress banner (openSessionId) and Home's first-launch card (intent) open this tab
  // with a param; consume it once, then clear it so it doesn't fire again.
  useEffect(() => {
    const openSessionId = route.params?.openSessionId as string | undefined;
    const intent = route.params?.intent as WorkoutsIntent | undefined;
    if (openSessionId) {
      setActiveSessionId(openSessionId);
      setMode("session");
      navigation.setParams({ openSessionId: undefined } as never);
    } else if (intent) {
      tabChosen.current = true;
      const section = sectionForIntent(intent);
      if (section) {
        setMode("list");
        setListTab(section);
        const exampleKey = route.params?.exampleKey as string | undefined;
        if (exampleKey) setOpenExample({ key: exampleKey });
      } else if (intent === "create") {
        startWorkoutForm();
      } else if (intent === "builder") {
        setMode("builder");
      }
      navigation.setParams({ intent: undefined, exampleKey: undefined } as never);
    }
  }, [route.params, navigation]);

  useEffect(() => {
    useActiveSessionStore.getState().setViewing(mode === "session");
  }, [mode]);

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
      setSelectedWorkoutId(null);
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
        // A session is already running (earlier, or on another device): go back into it.
        const current = await sessionService.getCurrent().catch(() => undefined);
        if (current) {
          resumeSession(current);
          return;
        }
      }
      const message = alreadyInProgress ? t("workouts.startErrorAlreadyInProgress") : t("common.error");
      setStartError(message);
      showAlert(t("common.error"), message);
    },
  });

  const startSession = (workoutId: string) => {
    setStartError(null);
    startSessionMutation.mutate(workoutId);
  };

  const invalidateAndReturn = () => {
    queryClient.invalidateQueries({ queryKey: ["workouts"] });
    if (selectedWorkoutId) queryClient.invalidateQueries({ queryKey: ["workout", selectedWorkoutId] });
    setMode("list");
    setListTab("mine");
    setSelectedWorkoutId(null);
  };

  const returnToList = () => {
    setMode("list");
    setActiveSessionId(null);
  };

  // The session really ended (completed or cancelled): the banner goes too.
  const finishSessionAndReturn = () => {
    useActiveSessionStore.getState().clear();
    queryClient.invalidateQueries({ queryKey: ["profile", "lifetimeSessionsCount"] });
    // GYM-211: the Progrès screen counts the session that just ended.
    queryClient.invalidateQueries({ queryKey: WEEKLY_PROGRESS_KEY });
    returnToList();
  };

  const openWorkoutMenu = (workout: WorkoutSummary) => {
    showAlert(workout.name, undefined, [
      { text: t("workouts.startSession"), onPress: () => startSession(workout.id) },
      {
        text: t("workouts.edit"),
        onPress: () => {
          setSelectedWorkoutId(workout.id);
          setMode("edit");
        },
      },
      {
        text: t("workouts.deleteWorkout"),
        style: "destructive",
        onPress: () =>
          showAlert(t("workouts.deleteConfirmTitle"), t("workouts.deleteConfirmMessage", { name: workout.name }), [
            { text: t("workouts.cancel"), style: "cancel" },
            { text: t("workouts.delete"), style: "destructive", onPress: () => deleteMutation.mutate(workout.id) },
          ]),
      },
      { text: t("workouts.cancel"), style: "cancel" },
    ]);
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
          starting={startSessionMutation.isPending}
          onBack={() => {
            setMode("list");
            setSelectedWorkoutId(null);
          }}
          onEdit={() => setMode("edit")}
          onDelete={() => deleteMutation.mutate(selectedWorkoutId)}
          onStartSession={() => startSession(selectedWorkoutId)}
        />
      </ScreenTransition>
    );
  }

  // Pinned actions sit right above the floating tab bar; the lists scroll under them.
  const tabBarTop = insets.bottom + spacing.md + FLOATING_TAB_BAR_HEIGHT;
  const listBottomPadding = tabBarTop + FOOTER_BUTTON_HEIGHT + spacing.sm * 2 + spacing.lg;
  const sectionOptions = workoutsSectionOptions(t, workouts?.length);
  const headerTitle = <Text style={{ color: tokens.textPrimary, ...typography.largeTitle }}>{t("tabs.workouts")}</Text>;
  const sectionControl = <SegmentedControl options={sectionOptions} value={listTab} onChange={setListTab} />;

  // GYM-205: the Exercices section is the former Exercices tab. It keeps its own modes (detail,
  // creation), so it takes the whole screen and only receives the title and the sections.
  if (listTab === "exercises") {
    return (
      <ScreenTransition transitionKey={mode}>
        <ExercisesScreen
          header={
            <>
              {headerTitle}
              {sectionControl}
            </>
          }
        />
      </ScreenTransition>
    );
  }

  return (
    <ScreenTransition transitionKey={mode}>
      <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
        <View
          style={[
            styles.header,
            { backgroundColor: tokens.surface, borderBottomColor: tokens.separator, paddingTop: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE },
          ]}>
          {headerTitle}
          {sectionControl}
        </View>

        <TabSwitchTransition index={listTab === "mine" ? 0 : 1} style={{ flex: 1 }}>
          {listTab === "mine" ? (
            <>
              {!workouts && (
                <LoadingFallback
                  skeleton={<WorkoutListSkeleton />}
                  isError={workoutsQuery.isError}
                  onRetry={() => workoutsQuery.refetch()}
                />
              )}
              {workouts && (
                <FlatList
                  data={workouts}
                  keyExtractor={(item) => item.id}
                  onScroll={onHeaderScroll}
                  scrollEventThrottle={16}
                  contentContainerStyle={[styles.list, { paddingBottom: listBottomPadding }]}
                  ListEmptyComponent={<MineEmpty onShowExamples={() => setListTab("examples")} />}
                  renderItem={({ item, index }) => (
                    <FadeSlideIn index={index}>
                      <WorkoutRow
                        workout={item}
                        colorIndex={index}
                        onPress={() => {
                          setSelectedWorkoutId(item.id);
                          setMode("detail");
                        }}
                        onMenu={() => openWorkoutMenu(item)}
                      />
                    </FadeSlideIn>
                  )}
                />
              )}
            </>
          ) : (
            <WorkoutExamplesList
              firstTime={!!workouts && workouts.length === 0}
              contentPaddingBottom={listBottomPadding}
              onScroll={onHeaderScroll}
              onAdded={() => undefined}
              openExample={openExample}
            />
          )}
        </TabSwitchTransition>

        <View
          pointerEvents="box-none"
          style={[styles.footer, { backgroundColor: tokens.groupedBackground, paddingBottom: tabBarTop + spacing.sm }]}>
          <Pressable
            testID="workouts-create"
            onPress={startWorkoutForm}
            accessibilityRole="button"
            style={({ pressed }) => [styles.footerCell, styles.footerButton, { backgroundColor: tokens.accent }, pressed && styles.pressed]}>
            <Ionicons name="add" size={18} color={tokens.onAccent} />
            <Text
              style={[styles.footerLabel, { color: tokens.onAccent }]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.85}>
              {t("workouts.createNew")}
            </Text>
          </Pressable>
          {/* Each button takes the width its label needs, then the two share what is left, so the
              longer "Générer un programme" label is no longer cut by a 50/50 split. */}
          <IntelligenceGlow borderRadius={radius.md} thickness={1.5} innerBackground={tokens.surface} style={styles.footerCell}>
            <Pressable
              testID="workouts-generate"
              onPress={() => setMode("builder")}
              accessibilityRole="button"
              style={({ pressed }) => [styles.footerButton, pressed && styles.pressed]}>
              <Ionicons name="sparkles" size={16} color={tokens.textPrimary} />
              <Text
                style={[styles.footerLabel, { color: tokens.textPrimary }]}
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.85}>
                {t("workouts.headerGenerate")}
              </Text>
            </Pressable>
          </IntelligenceGlow>
        </View>

        <ProfileHeaderButton hideProgress={hideProgress} scrolled={scrolled} />
      </View>
    </ScreenTransition>
  );
}

/** One workout in "Mes workouts": name, "6 exercices · 45 min", and "…" for the actions. */
function WorkoutRow({
  workout,
  colorIndex,
  onPress,
  onMenu,
}: {
  workout: WorkoutSummary;
  colorIndex: number;
  onPress: () => void;
  onMenu: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const meta = workoutMetaLine(workout.exerciseCount, workout.estimatedDurationMinutes, t);

  return (
    <Pressable
      testID={`workout-row-${workout.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${workout.name}, ${meta}`}
      style={({ pressed }) => [styles.row, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
      {/* GYM-236: a colored tile per row (categorical palette), so the list is not all text. */}
      <View testID={`workout-row-tile-${workout.id}`} style={[styles.rowTile, { backgroundColor: tokens.categorical[colorIndex % tokens.categorical.length] }]}>
        <Ionicons name="barbell" size={18} color={tokens.surface} />
      </View>
      <View style={styles.rowText}>
        <Text style={{ color: tokens.textPrimary, ...typography.headline }} numberOfLines={1}>
          {workout.name}
        </Text>
        <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Pressable
        onPress={onMenu}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t("workouts.moreActionsFor", { name: workout.name })}
        style={styles.menuButton}>
        <Ionicons name="ellipsis-horizontal" size={20} color={tokens.textSecondary} />
      </Pressable>
    </Pressable>
  );
}

/** "Mes workouts" with nothing in it yet (GYM-149): one sentence and one way forward. */
function MineEmpty({ onShowExamples }: { onShowExamples: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  return (
    <View style={[styles.empty, { backgroundColor: tokens.surface }]}>
      <View style={[styles.emptyIcon, { backgroundColor: tokens.surfaceSecondary }]}>
        <Ionicons name="barbell-outline" size={24} color={tokens.textPrimary} />
      </View>
      <Text style={{ color: tokens.textPrimary, ...typography.headline, textAlign: "center" }}>{t("workouts.noWorkoutsYet")}</Text>
      <Text style={{ color: tokens.textSecondary, ...typography.callout, textAlign: "center" }}>{t("workouts.noWorkoutsHint")}</Text>
      {/* GYM-236: the one action of the empty list is the main button. */}
      <Button testID="workouts-empty-examples" compact label={t("workouts.seeExamples")} onPress={onShowExamples} style={styles.emptyButton} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.lg, paddingLeft: spacing.lg, minHeight: 68 },
  rowText: { flex: 1, gap: 2, paddingVertical: spacing.md },
  rowTile: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  menuButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  empty: { borderRadius: radius.lg, padding: spacing.xl, alignItems: "center", gap: spacing.sm },
  emptyIcon: { width: 52, height: 52, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginBottom: spacing.xs },
  emptyButton: { marginTop: spacing.sm, paddingHorizontal: spacing.xl },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  footerCell: { flexGrow: 1, flexShrink: 1, flexBasis: "auto" },
  footerButton: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: spacing.sm,
    height: FOOTER_BUTTON_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
  },
  // GYM-194: on small iPhones (SE, mini, 14/16) a label that does not fit goes on two centred
  // lines instead of being cut ("Générer un progr…"). Two 18 pt lines fit the 48 pt button.
  footerLabel: { ...typography.callout, fontWeight: "600", flexShrink: 1, lineHeight: 18, textAlign: "center" },
  pressed: { opacity: 0.7 },
});
