import React, { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography, withAlpha } from "@/theme/tokens";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { EmptyState } from "@/components/EmptyState";
import { DetailSkeleton } from "@/components/ScreenSkeletons";
import { ScreenTransition } from "@/components/ScreenTransition";
import { ExerciseCardSkeletonGrid, ExerciseRowSkeletonList } from "./ExerciseSkeletons";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Card } from "@/components/Card";
import { BodyMap, BodyMapView, BodySelectorThumbnail, MuscleSelectionState, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { useBodyGestureLock } from "@/components/body3d/useBodyGestureLock";
import { MAIN_COLOR, SUB_COLOR } from "@/components/body3d/bodyModel";
import { ScreenHeader } from "@/components/ScreenHeader";
import { RowDivider, Section } from "@/components/Section";
import { ExerciseHistorySummary } from "@/exercises/ExerciseHistorySummary";
import { ExerciseSearchResult, useExerciseSearch, useNoEquipmentExercises } from "./exerciseSearch";
import { invalidateExerciseQueries, useLocalCatalog } from "./localCatalog";
import { ExerciseGroupId, ExerciseSections, ProgressiveLoader } from "./ExerciseSections";
import { useProgressiveCount } from "./progressiveLoading";
import { exerciseEquipment, exercisesInGroup, MUSCLE_GROUPS } from "./muscleGroups";
import { isNoEquipmentExercise } from "./noEquipment";
import { Chip } from "@/components/Chip";
import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton, useHeaderScrollVisibility } from "@/components/ProfileHeaderButton";
import { Button } from "@/components/Button";
import { AppSwitch } from "@/components/AppSwitch";
import { SegmentedControl } from "@/components/SegmentedControl";
import { WarpModal } from "@/components/motion/Warp";
import { SearchField } from "@/components/motion/SearchField";
import { Muscle, muscleService } from "@/services/muscleService";
import {
  CreateExerciseInput,
  ExerciseDetail,
  ExerciseSummary,
  MeasurementProfile,
  EXERCISE_PAGE_SIZE,
  exerciseService,
} from "@/services/exerciseService";
import { navigateToExercisePerformance } from "@/navigation/navigationRef";
import { pickImageFromLibrary, pickVideoOrGifFromLibrary } from "@/services/mediaPicker";
import { SettingsLink } from "@/components/SettingsLink";
import { mediaService, mediaUploadErrorKey } from "@/services/mediaService";
import { exerciseDisplayName, muscleDisplayName } from "@/i18n/catalogNames";
import { exerciseInstructionsText } from "@/i18n/exerciseInstructions";
import { MEDIA_BACKDROP, TIER_BADGE_COLOR } from "@/theme/fixedColors";

const TIER_LABEL_KEYS: Record<number, string> = {
  1: "exercises.matchTier1",
  2: "exercises.matchTier2",
  3: "exercises.matchTier3",
  4: "exercises.matchTier4",
  5: "exercises.matchTier5",
};

// Same amber Figma uses for every match-quality badge in the name-search panel (19:404),
// regardless of tier — a single fixed accent, not a per-tier color scale.

/** Stable empty body map selection for the name-only search modal. */
const NO_SELECTION: Record<string, MuscleSelectionState> = {};

/**
 * Exercise catalog. Since GYM-205 it is the "Exercices" section of the Workouts tab: `header`
 * replaces the large title with the Workouts title and its section control.
 */
export function ExercisesScreen({ header }: { header?: React.ReactNode } = {}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const navigation = useNavigation();
  // Called unconditionally, before the early returns below, so the hook order stays stable
  // across every mode (Rules of Hooks) — mirrors the same fix in WorkoutsScreen.
  const insets = useSafeAreaInsets();

  const [mode, setMode] = useState<"list" | "group" | "detail" | "create">("list");
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  // GYM-206: muscle group (or own exercises) whose full list is open, also where detail goes back to.
  const [openGroup, setOpenGroup] = useState<ExerciseGroupId | null>(null);

  const [bodyMapView, setBodyMapView] = useState<BodyMapView>("front");
  const [selection, setSelection] = useState<Record<string, MuscleSelectionState>>({});
  // True while a finger is on the 3D body: scroll and tab swipe pause so the body can be handled.
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const [showNameSearch, setShowNameSearch] = useState(false);
  // GYM-157: "Sans matériel" filter, applied to the list, the body map results and the name search.
  const [noEquipment, setNoEquipment] = useState(false);
  const noEquipmentQuery = useNoEquipmentExercises(noEquipment);

  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  const mainCodes = Object.entries(selection)
    .filter(([, state]) => state === "main")
    .map(([code]) => code);
  const subCodes = Object.entries(selection)
    .filter(([, state]) => state === "sub")
    .map(([code]) => code);
  const hasSelection = mainCodes.length > 0 || subCodes.length > 0;

  const muscleSearchQuery = useQuery({
    queryKey: ["exercises-by-muscles", mainCodes, subCodes],
    queryFn: () => exerciseService.searchByMuscles(mainCodes, subCodes),
    enabled: hasSelection,
  });

  // GYM-206: without a filter the catalog is browsed by muscle group, read straight from the local
  // catalog (GYM-198), so the rows are there at once, offline too.
  const catalog = useLocalCatalog((state) => state.catalog);
  const ownExercises = useLocalCatalog((state) => state.own);
  const groupList = useMemo(() => {
    if (openGroup === "OWN") return ownExercises;
    const group = MUSCLE_GROUPS.find((g) => g.key === openGroup);
    return group ? exercisesInGroup(catalog, group) : [];
  }, [catalog, openGroup, ownExercises]);

  // Body map results, kept to the no-equipment exercises when that filter is on.
  const muscleResults = useMemo(
    () => (noEquipment ? muscleSearchQuery.data?.filter((r) => isNoEquipmentExercise(r.exercise)) : muscleSearchQuery.data),
    [noEquipment, muscleSearchQuery.data],
  );

  const { onScroll: onHeaderScroll, hideProgress, scrolled } = useHeaderScrollVisibility();

  const toggleMuscle = (code: string) => {
    setSelection((current) => {
      const next = { ...current };
      const state = next[code] ?? "none";
      if (state === "none") next[code] = "main";
      else if (state === "main") next[code] = "sub";
      else delete next[code];
      return next;
    });
  };

  const detailQuery = useQuery({
    queryKey: ["exercise", selectedExerciseId],
    queryFn: () => exerciseService.getDetail(selectedExerciseId as string),
    enabled: mode === "detail" && !!selectedExerciseId,
  });

  const allMuscles = musclesQuery.data ?? [];
  const muscleLeaves = allMuscles.filter((m) => m.parentCode !== null);
  const muscleName = (code: string) => muscleDisplayName(code, allMuscles.find((m) => m.code === code)?.name);

  const openDetail = (exercise: ExerciseSummary) => {
    setSelectedExerciseId(exercise.id);
    setMode("detail");
  };

  const openGroupList = (group: ExerciseGroupId) => {
    setOpenGroup(group);
    setMode("group");
  };

  const closeGroupList = () => {
    setOpenGroup(null);
    setMode("list");
  };

  // The floating pill nav only fits the browsing list — detail and create have their own
  // full-width layouts, so hide it there.
  // Also disable the swipe-between-tabs gesture outside "list" mode - otherwise a stray
  // horizontal swipe while editing/mid-session could throw the user onto another tab and
  // lose their place.
  useEffect(() => {
    navigation.setOptions({
      tabBarStyle: mode === "list" ? undefined : { display: "none" },
      swipeEnabled: mode === "list" && !bodyLocked,
    });
  }, [bodyLocked, mode, navigation]);

  if (mode === "detail") {
    return (
      <ScreenTransition transitionKey={mode}>
        <ExerciseDetailView
          exerciseId={selectedExerciseId}
          detail={detailQuery.data}
          isLoading={detailQuery.isLoading}
          muscles={allMuscles}
          muscleName={muscleName}
          onBack={() => setMode(openGroup ? "group" : "list")}
        />
      </ScreenTransition>
    );
  }

  if (mode === "group" && openGroup) {
    const title = openGroup === "OWN" ? t("exercises.myExercises") : t(`exercises.muscleGroups.${openGroup}`);
    return (
      <ScreenTransition transitionKey={mode}>
        <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
          <ScreenHeader title={title} onBack={closeGroupList} />
          <GroupList exercises={groupList} onPressExercise={openDetail} bottomInset={insets.bottom} />
        </View>
      </ScreenTransition>
    );
  }

  if (mode === "create") {
    return (
      <ScreenTransition transitionKey={mode}>
        <CreateExerciseForm
          muscles={muscleLeaves}
          onCancel={() => setMode("list")}
          onCreated={() => {
            // GYM-198: the new exercise is already in the local catalog, recompute every list.
            invalidateExerciseQueries(queryClient);
            setMode("list");
          }}
        />
      </ScreenTransition>
    );
  }

  return (
    <ScreenTransition transitionKey={mode}>
      <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
        <View
          style={[
            styles.listHeader,
            { backgroundColor: tokens.surface, borderBottomColor: tokens.separator, paddingTop: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE },
          ]}>
          {/* Large title first, search field under it: the iOS order (was the other way round). */}
          {header ?? <Text style={{ color: tokens.textPrimary, ...typography.largeTitle }}>{t("tabs.exercises")}</Text>}
          <Pressable
            onPress={() => setShowNameSearch(true)}
            accessibilityRole="search"
            style={({ pressed }) => [
              styles.searchBarFull,
              { backgroundColor: tokens.surfaceSecondary },
              pressed && styles.pressed,
            ]}>
            <Ionicons name="search" size={17} color={tokens.textSecondary} />
            <Text style={{ color: tokens.textSecondary, fontSize: 15 }} numberOfLines={1}>
              {t("exercises.searchByName")}
            </Text>
          </Pressable>
          <View style={styles.headerFilters}>
            <Chip label={t("exercises.noEquipmentFilter")} selected={noEquipment} onPress={() => setNoEquipment((v) => !v)} />
          </View>
        </View>

        <ScrollView
          scrollEnabled={!bodyLocked}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE }]}
          onScroll={onHeaderScroll}
          scrollEventThrottle={16}>
          <BodyMap muscles={muscleLeaves} selection={selection} onToggle={toggleMuscle} view={bodyMapView} onViewChange={setBodyMapView} />

          <Button label={t("exercises.createCustom")} onPress={() => setMode("create")} style={styles.createButton} />

          {(noEquipment || hasSelection) && (
            <Text style={{ color: tokens.textSecondary, ...typography.caption, marginTop: spacing.sm }}>
              {t(noEquipment ? "exercises.noEquipmentExercises" : "exercises.allExercises")}
            </Text>
          )}

          {noEquipment && !hasSelection ? (
            <>
              {noEquipmentQuery.isLoading && <ExerciseCardSkeletonGrid />}
              {noEquipmentQuery.data && noEquipmentQuery.data.length === 0 && (
                <EmptyState icon="search-outline" message={t("exercises.noResults")} />
              )}
              <View style={styles.exoList}>
                {noEquipmentQuery.data?.map((exercise, index) => (
                  <FadeSlideIn key={exercise.id} index={index % EXERCISE_PAGE_SIZE}>
                    <ExoCard exercise={exercise} onPress={() => openDetail(exercise)} />
                  </FadeSlideIn>
                ))}
              </View>
            </>
          ) : hasSelection ? (
            <>
              {muscleSearchQuery.isLoading && <ExerciseCardSkeletonGrid />}
              {muscleResults && muscleResults.length === 0 && (
                <EmptyState icon="search-outline" message={t("exercises.noResults")} />
              )}
              <View style={styles.exoList}>
                {muscleResults?.map((result, index) => (
                  <FadeSlideIn key={result.exercise.id} index={index}>
                    <ExoCard exercise={result.exercise} onPress={() => openDetail(result.exercise)} />
                  </FadeSlideIn>
                ))}
              </View>
            </>
          ) : (
            <ExerciseSections
              catalog={catalog}
              own={ownExercises}
              onOpenGroup={openGroupList}
              onPressExercise={openDetail}
              onCreateExercise={() => setMode("create")}
            />
          )}
        </ScrollView>

        <NameSearchModal
          visible={showNameSearch}
          noEquipment={noEquipment}
          muscles={allMuscles}
          onClose={() => setShowNameSearch(false)}
          onSelect={(exercise) => {
            setShowNameSearch(false);
            openDetail(exercise);
          }}
          onCreateExercise={() => {
            setShowNameSearch(false);
            setMode("create");
          }}
        />

        {/* Rendered last so it paints above the header and scroll content instead of relying only
            on zIndex, which some RN/platform combinations don't honor against later siblings. */}
        <ProfileHeaderButton hideProgress={hideProgress} scrolled={scrolled} />
      </View>
    </ScreenTransition>
  );
}

/** GYM-206: a muscle group's full list, loaded 10, 10, 20, 40, 80 at a time (GYM-207). */
function GroupList({
  exercises,
  onPressExercise,
  bottomInset,
}: {
  exercises: ExerciseSummary[];
  onPressExercise: (exercise: ExerciseSummary) => void;
  bottomInset: number;
}) {
  const { t } = useTranslation();
  const { count, hasMore, loadMore } = useProgressiveCount(exercises.length);
  return (
    <FlatList
      data={exercises.slice(0, count)}
      keyExtractor={(exercise) => exercise.id}
      initialNumToRender={EXERCISE_PAGE_SIZE}
      contentContainerStyle={[styles.list, styles.exoList, { paddingBottom: bottomInset + spacing.xl }]}
      ListEmptyComponent={<EmptyState icon="search-outline" message={t("exercises.noResults")} />}
      renderItem={({ item }) => <ExoCard exercise={item} onPress={() => onPressExercise(item)} />}
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      ListFooterComponent={hasMore ? <ProgressiveLoader /> : undefined}
    />
  );
}

/**
 * Horizontal bar used everywhere the exercise list is browsed (default "Tous les exercices" list
 * and muscle-filtered results alike) — two parts: a square photo thumbnail, then the exercise
 * name. Third-party media (Gym visual, via hasaneyldrm/exercises-dataset) falls back to a plain
 * placeholder tile for exercises without one (hand-seeded or user-created) instead of leaving a
 * blank photo slot.
 */
function ExoCard({ exercise, onPress }: { exercise: ExerciseSummary; onPress: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const equipment = exerciseEquipment(exercise);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.exoRow, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
      <View style={styles.exoRowPhoto}>
        {exercise.photoUrl ? (
          <Image source={{ uri: exercise.photoUrl }} style={styles.exoRowImage} resizeMode="cover" />
        ) : (
          <View style={[styles.exoRowImage, styles.exoCardPlaceholder, { backgroundColor: tokens.surfaceSecondary }]}>
            <Ionicons name="barbell-outline" size={22} color={tokens.textTertiary} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500", lineHeight: 20 }}>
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

function NameSearchModal({
  visible,
  noEquipment,
  muscles,
  onClose,
  onSelect,
  onCreateExercise,
}: {
  visible: boolean;
  noEquipment: boolean;
  muscles: Muscle[];
  onClose: () => void;
  onSelect: (exercise: ExerciseSummary) => void;
  onCreateExercise: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [searchText, setSearchText] = useState("");

  // Exercise name or muscle name, same search as the workout form's exercise picker.
  const search = useExerciseSearch({ text: visible ? searchText : "", selection: NO_SELECTION, muscles, noEquipment });

  const muscleName = (code: string) => muscleDisplayName(code, muscles.find((m) => m.code === code)?.name);
  const muscleSummary = (result: ExerciseSearchResult) => result.exercise.muscles.map((m) => muscleName(m.muscleCode)).join(" · ");

  return (
    // Command palette (motion.dev react-command-palette): the app warps back while the palette
    // drops in from the top, the search icon reacts to focus/loading, results cascade in.
    <WarpModal visible={visible} onClose={onClose} placement="top">
      <View style={[styles.modalCard, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
        <View style={styles.modalHeaderRow}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("exercises.searchByName")}</Text>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t("common.cancel")}
            style={[styles.closeButton, { backgroundColor: tokens.surfaceSecondary }]}>
            <Ionicons name="close" size={16} color={tokens.textPrimary} />
          </Pressable>
        </View>

        <SearchField
          value={searchText}
          onChangeText={setSearchText}
          placeholder={t("exercises.searchMuscleNamePlaceholder")}
          busy={search.isLoading}
          autoFocus
          style={{ marginBottom: spacing.md }}
        />

        <ScrollView style={styles.modalResults} keyboardShouldPersistTaps="handled">
          {searchText.trim() === "" && !noEquipment && <EmptyState icon="search-outline" message={t("exercises.searchEmptyHint")} />}
          {search.isLoading && <ExerciseRowSkeletonList />}
          {search.hasQuery && !search.isLoading && search.results.length === 0 && (
            <EmptyState icon="search-outline" message={t("exercises.noResults")} />
          )}
          {search.results.map((result, index) => (
            <FadeSlideIn key={result.exercise.id} index={Math.min(index, 8)} distance={8} duration={240}>
              <Pressable
                onPress={() => onSelect(result.exercise)}
                style={({ pressed }) => [
                  styles.resultRow,
                  { backgroundColor: tokens.surfaceSecondary },
                  pressed && styles.pressed,
                ]}>
                <View style={[styles.resultIcon, { backgroundColor: tokens.surface }]}>
                  <Ionicons name="barbell-outline" size={16} color={tokens.textPrimary} />
                </View>
                <View style={styles.resultText}>
                  <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }} numberOfLines={2}>
                    {exerciseDisplayName(result.exercise.code, result.exercise.name)}
                  </Text>
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
                    {muscleSummary(result)}
                  </Text>
                </View>
                {result.matchTier != null && (
                  <Text style={{ color: TIER_BADGE_COLOR, ...typography.caption }}>{t(TIER_LABEL_KEYS[result.matchTier])}</Text>
                )}
                <Ionicons name="return-down-forward-outline" size={16} color={tokens.textTertiary} />
              </Pressable>
            </FadeSlideIn>
          ))}
        </ScrollView>

        {/* GYM-151: the sort explanation sentence is gone, each result already shows its match label. */}
        <Button label={t("exercises.createCustom")} onPress={onCreateExercise} style={styles.topButton} />
      </View>
    </WarpModal>
  );
}

function ExerciseDetailView({
  detail,
  isLoading,
  muscles,
  muscleName,
  onBack,
}: {
  exerciseId: string | null;
  detail: ExerciseDetail | undefined;
  isLoading: boolean;
  muscles: Muscle[];
  muscleName: (code: string) => string;
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { tokens } = useTheme();
  // Hook must run unconditionally (before the `detail &&` early branch below), Rules of Hooks.
  const [muscleView, setMuscleView] = useState<BodyMapView>("front");
  const bodyLocked = useBodyGestureLock((state) => state.locked);

  const primaryCodes = useMemo(
    () => detail?.muscles.filter((m) => m.role === "PRIMARY").map((m) => m.muscleCode) ?? [],
    [detail],
  );
  const secondaryCodes = useMemo(
    () => detail?.muscles.filter((m) => m.role === "SECONDARY").map((m) => m.muscleCode) ?? [],
    [detail],
  );
  // Primary muscles first, then secondary.
  const orderedMuscles = useMemo(
    () => [...(detail?.muscles ?? [])].sort((x, y) => (x.role === y.role ? 0 : x.role === "PRIMARY" ? -1 : 1)),
    [detail],
  );
  // GYM-191: instructions in the app's language for catalog exercises, French from the backend otherwise.
  // i18n.language in the dependencies: switching the language swaps the text at once.
  const steps = useMemo(
    () => splitInstructions(exerciseInstructionsText(detail?.code, detail?.instructions ?? null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [detail, i18n.language],
  );

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScreenHeader title={t("exercises.detailTitle")} onBack={onBack} />

      {isLoading && !detail && <DetailSkeleton />}

      {detail && (
        <ScrollView scrollEnabled={!bodyLocked} style={{ flex: 1 }} contentContainerStyle={styles.detailScroll}>
          <FadeSlideIn index={0} style={{ gap: spacing.xl }}>
            {/* Third-party media (Gym visual): the animated GIF when there is one, else the photo.
                Drawn on white in both themes, the media itself has a white background. Kept at its
                original resolution (contain, never upscaled past the frame). Its attribution stays
                at the bottom of the page, as the media's redistribution terms require. */}
            {detail.videoUrl || detail.photoUrl ? (
              <View style={styles.mediaFrame}>
                <Image
                  source={{ uri: (detail.videoUrl ?? detail.photoUrl) as string }}
                  style={styles.mediaImage}
                  resizeMode="contain"
                  accessibilityLabel={exerciseDisplayName(detail.code, detail.name)}
                />
              </View>
            ) : null}

            <View style={{ gap: spacing.sm }}>
              <Text style={[styles.detailName, { color: tokens.textPrimary }]}>{exerciseDisplayName(detail.code, detail.name)}</Text>
              {detail.description && (
                <Text style={{ color: tokens.textSecondary, ...typography.callout, lineHeight: 21 }}>{detail.description}</Text>
              )}
              <View style={styles.tagRow}>
                {detail.measurementProfiles.map((profile) => (
                  <View key={profile} style={[styles.tag, { backgroundColor: tokens.surfaceSecondary }]}>
                    <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t(PROFILE_LABEL_KEYS[profile])}</Text>
                  </View>
                ))}
                {!detail.systemExercise && (
                  <View style={[styles.tag, { backgroundColor: tokens.surfaceSecondary }]}>
                    <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("exercises.customBadge")}</Text>
                  </View>
                )}
              </View>
            </View>

            <ExerciseHistorySummary exerciseId={detail.id} />

            <Pressable
              onPress={() => navigateToExercisePerformance(detail.id, exerciseDisplayName(detail.code, detail.name))}
              accessibilityRole="button"
              style={({ pressed }) => [styles.linkRow, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
              <View style={[styles.linkRowIcon, { backgroundColor: withAlpha(tokens.chart, 0.16) }]}>
                <Ionicons name="stats-chart-outline" size={16} color={tokens.chart} />
              </View>
              <Text style={{ color: tokens.textPrimary, ...typography.body, flex: 1 }}>{t("exercises.viewPerformanceShort")}</Text>
              <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
            </Pressable>

            <Section title={t("exercises.muscles")} contentStyle={styles.musclesCard}>
              <WorkoutMuscleVisualization
                muscles={muscles}
                targetedMuscleCodes={primaryCodes}
                secondaryMuscleCodes={secondaryCodes}
                view={muscleView}
                onViewChange={setMuscleView}
                height={300}
                showLegend
              />
              <View>
                {orderedMuscles.map((m, index) => {
                  const isPrimary = m.role === "PRIMARY";
                  return (
                    <View key={m.muscleCode}>
                      {index > 0 && <RowDivider inset={spacing.lg + spacing.sm} />}
                      <View style={styles.muscleRoleRow}>
                        <View style={[styles.muscleDot, { backgroundColor: isPrimary ? MAIN_COLOR : SUB_COLOR }]} />
                        <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: isPrimary ? "600" : "400", flex: 1 }}>
                          {muscleName(m.muscleCode)}
                        </Text>
                        <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                          {isPrimary ? t("exercises.primary") : t("exercises.secondary")}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
              <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("exercises.muscleVisualizationHint")}</Text>
            </Section>

            {steps.length > 0 && (
              <Section title={t("exercises.instructions")} contentStyle={styles.stepsCard}>
                {steps.length === 1 ? (
                  <Text style={{ color: tokens.textPrimary, ...typography.callout, lineHeight: 22 }}>{steps[0]}</Text>
                ) : (
                  steps.map((step, index) => (
                    <View key={index} style={styles.stepRow}>
                      <View style={[styles.stepBadge, { backgroundColor: tokens.surfaceSecondary }]}>
                        <Text style={[styles.stepBadgeText, { color: tokens.textPrimary }]}>{index + 1}</Text>
                      </View>
                      <Text style={{ color: tokens.textPrimary, ...typography.callout, lineHeight: 22, flex: 1 }}>{step}</Text>
                    </View>
                  ))
                )}
              </Section>
            )}

            {detail.mediaAttribution && (
              <Text style={{ color: tokens.textTertiary, fontSize: 12, textAlign: "center" }}>{detail.mediaAttribution}</Text>
            )}
          </FadeSlideIn>
        </ScrollView>
      )}
    </View>
  );
}

const PROFILE_LABEL_KEYS: Record<MeasurementProfile, string> = {
  WEIGHTED_REPS: "workouts.measurementProfileWeightedReps",
  BODYWEIGHT_REPS: "workouts.measurementProfileBodyweightReps",
  TIME: "workouts.measurementProfileTime",
  WEIGHTED_TIME: "workouts.measurementProfileWeightedTime",
};

/** Splits the instructions paragraph into steps, one per sentence (kept whole when it is short). */
function splitInstructions(text: string | null): string[] {
  if (!text) return [];
  const sentences = (text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [])
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 1);
  return sentences.length >= 2 ? sentences : [text.trim()];
}

/** Custom exercise form, also opened from the workout form (which adds the created exercise). */
export function CreateExerciseForm({
  muscles,
  onCancel,
  onCreated,
}: {
  muscles: Muscle[];
  onCancel: () => void;
  onCreated: (exercise: ExerciseDetail) => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const [name, setName] = useState("");
  const [bodyMapView, setBodyMapView] = useState<BodyMapView>("front");
  const [selection, setSelection] = useState<Record<string, MuscleSelectionState>>({});
  // True while a finger is on the 3D body: scroll and tab swipe pause so the body can be handled.
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const [bodyweight, setBodyweight] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [photoLocalUri, setPhotoLocalUri] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [videoLocalUri, setVideoLocalUri] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [mediaUploading, setMediaUploading] = useState<"photo" | "video" | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaDenied, setMediaDenied] = useState(false);

  const createMutation = useMutation({
    mutationFn: (input: CreateExerciseInput) => exerciseService.create(input),
    onSuccess: (created) => onCreated(created),
  });

  const handlePickPhoto = async () => {
    const result = await pickImageFromLibrary();
    if (result.kind === "cancelled") return;
    if (result.kind === "denied") {
      setMediaError(t("exercises.mediaLibraryDenied"));
      setMediaDenied(true);
      return;
    }
    const picked = result.media;
    setMediaError(null);
    setMediaDenied(false);
    setPhotoLocalUri(picked.uri);
    setMediaUploading("photo");
    try {
      setPhotoUrl(await mediaService.upload(picked));
    } catch (uploadError) {
      setPhotoLocalUri(null);
      setMediaError(t(mediaUploadErrorKey(uploadError) ?? "exercises.mediaUploadError"));
    } finally {
      setMediaUploading(null);
    }
  };

  const handlePickVideo = async () => {
    const result = await pickVideoOrGifFromLibrary();
    if (result.kind === "cancelled") return;
    if (result.kind === "denied") {
      setMediaError(t("exercises.mediaLibraryDenied"));
      setMediaDenied(true);
      return;
    }
    const picked = result.media;
    setMediaError(null);
    setMediaDenied(false);
    setVideoLocalUri(picked.uri);
    setMediaUploading("video");
    try {
      setVideoUrl(await mediaService.upload(picked));
    } catch (uploadError) {
      setVideoLocalUri(null);
      setMediaError(t(mediaUploadErrorKey(uploadError) ?? "exercises.mediaUploadError"));
    } finally {
      setMediaUploading(null);
    }
  };

  const toggleMuscle = (code: string) => {
    setSelection((current) => {
      const next = { ...current };
      const state = next[code] ?? "none";
      if (state === "none") next[code] = "main";
      else if (state === "main") next[code] = "sub";
      else delete next[code];
      return next;
    });
  };

  const selectedCount = Object.keys(selection).length;

  const onSubmit = () => {
    setError(null);
    if (name.trim() === "") {
      setError(t("exercises.createErrorEmptyName"));
      return;
    }
    if (selectedCount === 0) {
      setError(t("exercises.createErrorEmptyMuscles"));
      return;
    }

    createMutation.mutate({
      name: name.trim(),
      description: null,
      movementType: null,
      measurementProfiles: [bodyweight ? "BODYWEIGHT_REPS" : "WEIGHTED_REPS"],
      muscles: Object.entries(selection).map(([muscleCode, state]) => ({
        muscleCode,
        role: state === "main" ? "PRIMARY" : "SECONDARY",
      })),
      photoUrl,
      videoUrl,
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <View
        style={[
          styles.formHeader,
          { backgroundColor: tokens.surface, borderBottomColor: tokens.separator, paddingTop: insets.top },
        ]}>
        <Pressable onPress={onCancel} style={[styles.backButton, { backgroundColor: tokens.surfaceSecondary }]} hitSlop={8}>
          <Ionicons name="chevron-back" size={18} color={tokens.textPrimary} />
        </Pressable>
        <Text style={{ color: tokens.textPrimary, ...typography.headline, fontWeight: "600" }}>
          {t("exercises.createTitle")}
        </Text>
      </View>

      <ScrollView scrollEnabled={!bodyLocked} style={styles.container} contentContainerStyle={{ paddingBottom: spacing.xl }}>
        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>{t("exercises.name")}</Text>
        <View style={[styles.fieldBox, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          <TextInput
            style={[styles.fieldInput, { color: tokens.textPrimary }]}
            placeholder={t("exercises.namePlaceholder")}
            placeholderTextColor={tokens.textTertiary}
            value={name}
            onChangeText={setName}
          />
        </View>

        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>{t("exercises.photo")}</Text>
        <Pressable
          onPress={handlePickPhoto}
          style={[styles.mediaPickerRow, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          {photoLocalUri ? (
            <Image source={{ uri: photoLocalUri }} style={styles.mediaPickerThumb} />
          ) : (
            <View
              style={[
                styles.mediaPickerThumb,
                styles.mediaPickerThumbPlaceholder,
                { backgroundColor: tokens.surfaceSecondary },
              ]}>
              <Ionicons name="image-outline" size={22} color={tokens.textTertiary} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ color: tokens.textPrimary, ...typography.body, fontWeight: "500" }}>
              {photoLocalUri ? t("exercises.mediaChange") : t("exercises.mediaPickPhoto")}
            </Text>
            {mediaUploading === "photo" && (
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("exercises.mediaUploading")}</Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
        </Pressable>

        <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>{t("exercises.video")}</Text>
        <Pressable
          onPress={handlePickVideo}
          style={[styles.mediaPickerRow, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          <View
            style={[
              styles.mediaPickerThumb,
              styles.mediaPickerThumbPlaceholder,
              { backgroundColor: tokens.surfaceSecondary },
            ]}>
            <Ionicons name={videoLocalUri ? "videocam" : "videocam-outline"} size={22} color={tokens.textTertiary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: tokens.textPrimary, ...typography.body, fontWeight: "500" }}>
              {videoLocalUri ? t("exercises.mediaChange") : t("exercises.mediaPickVideo")}
            </Text>
            {mediaUploading === "video" && (
              <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("exercises.mediaUploading")}</Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
        </Pressable>
        {mediaError && <Text style={{ color: tokens.error, marginTop: spacing.sm }}>{mediaError}</Text>}
        {mediaDenied && <SettingsLink />}

        <View style={styles.muscleSectionHeader}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: tokens.textPrimary, ...typography.body, fontWeight: "500" }}>{t("exercises.muscles")}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("exercises.muscleSelectorHint")}</Text>
          </View>
          <View style={[styles.countPill, { backgroundColor: tokens.surfaceSecondary, flexShrink: 0 }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
              {t("exercises.musclesSelectedCount", { count: selectedCount })}
            </Text>
          </View>
        </View>

        <View style={[styles.selectorCard, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          <BodySelectorThumbnail muscles={muscles} selection={selection} onToggle={toggleMuscle} view={bodyMapView} />
          <View style={styles.selectorSide}>
            <SegmentedControl
              options={[
                { value: "front" as BodyMapView, label: t("exercises.bodyMapFront") },
                { value: "back" as BodyMapView, label: t("exercises.bodyMapBack") },
              ]}
              value={bodyMapView}
              onChange={setBodyMapView}
            />
          </View>
        </View>

        <View style={[styles.toggleRow, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: tokens.textPrimary, ...typography.body, fontWeight: "500" }}>
              {t("exercises.bodyweightToggleLabel")}
            </Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("exercises.bodyweightToggleHint")}</Text>
          </View>
          <AppSwitch value={bodyweight} onValueChange={setBodyweight} />
        </View>

        {error && <Text style={{ color: tokens.error, marginTop: spacing.sm }}>{error}</Text>}
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
        ]}>
        <Button label={t("exercises.cancel")} onPress={onCancel} variant="secondary" style={styles.cancelButton} />
        <Button
          label={t("exercises.saveExercise")}
          onPress={onSubmit}
          disabled={mediaUploading !== null}
          style={styles.bottomBarButton}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  detailScroll: { padding: spacing.lg, paddingBottom: spacing.xxl },
  detailName: { fontSize: 34, fontWeight: "700", lineHeight: 41 },
  mediaFrame: { backgroundColor: MEDIA_BACKDROP, borderRadius: radius.lg, overflow: "hidden", height: 260, alignItems: "center", justifyContent: "center" },
  mediaImage: { width: "100%", height: "100%" },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  linkRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg, borderRadius: radius.lg },
  linkRowIcon: { width: 30, height: 30, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  musclesCard: { padding: spacing.lg, gap: spacing.md },
  muscleRoleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
  muscleDot: { width: 10, height: 10, borderRadius: radius.pill },
  stepsCard: { padding: spacing.lg, gap: spacing.md },
  stepRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  stepBadge: { width: 24, height: 24, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: 1 },
  stepBadgeText: { fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  mediaBlock: {
    alignItems: "center",
    marginTop: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.lg,
  },
  mediaHeroImage: { width: 220, height: 220, borderRadius: radius.md },
  muscleRoleBadge: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill },
  exoList: { gap: spacing.sm, marginTop: spacing.sm },
  exoRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, padding: spacing.sm },
  exoRowPhoto: { width: 56, height: 56, borderRadius: radius.md, overflow: "hidden" },
  exoRowImage: { width: "100%", height: "100%" },
  exoCardPlaceholder: { alignItems: "center", justifyContent: "center" },
  loadMoreRow: { alignItems: "center", paddingVertical: spacing.lg },
  container: { flex: 1, padding: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl },
  bottomBar: { flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderTopWidth: 1 },
  bottomBarButton: { flex: 1 },
  cancelButton: { width: 112 },
  filterRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md },
  topButton: { marginTop: spacing.sm },
  createButton: { marginTop: spacing.md, marginBottom: spacing.md },
  headerFilters: { flexDirection: "row" },
  pressed: { opacity: 0.7 },
  // Was a small pill squeezed next to the title - moved to its own full-width row at the very
  // top of the page, above the title, since it was easy to miss there.
  listHeader: {
    flexDirection: "column",
    gap: spacing.sm,
    borderBottomWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  searchBarFull: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    height: 40,
    width: "100%",
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  modalCard: { maxHeight: 560, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg },
  modalHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md },
  closeButton: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  modalResults: { marginBottom: spacing.sm },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  resultIcon: { width: 32, height: 32, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  resultText: { gap: 2, flex: 1 },
  backPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    height: 36,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.pill,
    marginBottom: spacing.lg,
  },
  title: { ...typography.title },
  label: {
    fontSize: typography.caption.fontSize,
    fontWeight: "600",
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  divider: { height: 1 },
  formHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    height: 64,
    borderBottomWidth: 1,
    paddingHorizontal: spacing.lg,
  },
  backButton: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  fieldLabel: { ...typography.body, fontWeight: "500", marginTop: spacing.lg, marginBottom: spacing.sm },
  fieldBox: { height: 48, borderWidth: 1, borderRadius: radius.md, justifyContent: "center", paddingHorizontal: 14 },
  fieldInput: { fontSize: typography.body.fontSize },
  muscleSectionHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  countPill: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill },
  selectorCard: {
    flexDirection: "row",
    gap: 14,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  selectorSide: { flex: 1, justifyContent: "flex-start" },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 14,
    marginTop: spacing.lg,
  },
  mediaPickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  mediaPickerThumb: { width: 44, height: 44, borderRadius: radius.md },
  mediaPickerThumbPlaceholder: { alignItems: "center", justifyContent: "center" },
});
