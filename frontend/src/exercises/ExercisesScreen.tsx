import React, { useEffect, useMemo, useState } from "react";
import {
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { RibbonLoader } from "@/components/RibbonLoader";
import { ExerciseCardSkeletonGrid, ExerciseRowSkeletonList } from "./ExerciseSkeletons";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Card } from "@/components/Card";
import { BodyMap, BodyMapView, BodySelectorThumbnail, MuscleSelectionState, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { PROFILE_HEADER_BUTTON_CLEARANCE, ProfileHeaderButton, useHeaderScrollVisibility } from "@/components/ProfileHeaderButton";
import { Button } from "@/components/Button";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Muscle, muscleService } from "@/services/muscleService";
import {
  CreateExerciseInput,
  ExerciseDetail,
  ExerciseSummary,
  MuscleSearchResult,
  EXERCISE_PAGE_SIZE,
  exerciseService,
} from "@/services/exerciseService";
import { navigateToExercisePerformance } from "@/navigation/navigationRef";
import { pickImageFromLibrary, pickVideoOrGifFromLibrary } from "@/services/mediaPicker";
import { mediaService } from "@/services/mediaService";

const TIER_LABEL_KEYS: Record<number, string> = {
  1: "exercises.matchTier1",
  2: "exercises.matchTier2",
  3: "exercises.matchTier3",
  4: "exercises.matchTier4",
  5: "exercises.matchTier5",
};

// Same amber Figma uses for every match-quality badge in the name-search panel (19:404),
// regardless of tier — a single fixed accent, not a per-tier color scale.
const TIER_BADGE_COLOR = "#F5B84B";
/** Normalizes for accent/case-insensitive substring matching ("pectoraux" ~ "Pectoraux"). */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Figma's "Recherche par nom" (19:404) types a muscle name ("chest") and gets the same
 * exact/même-groupe/principal-seul tiers the body map produces when that muscle is tapped
 * directly — so this resolves the typed text against real muscle names (leaves and top-level
 * groups alike) and reuses the existing by-muscles tier search rather than inventing a separate
 * exercise-name index.
 */
function resolveMuscleCodes(muscles: Muscle[], text: string): string[] {
  const needle = normalize(text);
  if (!needle) return [];
  const codes = new Set<string>();
  for (const muscle of muscles) {
    if (!normalize(muscle.name).includes(needle)) continue;
    if (muscle.parentCode === null) {
      muscles.filter((m) => m.parentCode === muscle.code).forEach((child) => codes.add(child.code));
    } else {
      codes.add(muscle.code);
    }
  }
  return Array.from(codes);
}

export function ExercisesScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const navigation = useNavigation();
  // Called unconditionally, before the early returns below, so the hook order stays stable
  // across every mode (Rules of Hooks) — mirrors the same fix in WorkoutsScreen.
  const insets = useSafeAreaInsets();

  const [mode, setMode] = useState<"list" | "detail" | "create">("list");
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);

  const [bodyMapView, setBodyMapView] = useState<BodyMapView>("front");
  const [selection, setSelection] = useState<Record<string, MuscleSelectionState>>({});
  const [showNameSearch, setShowNameSearch] = useState(false);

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

  // Figma "Exercices - liste" (19:250) browses every exercise as a photo list by default — only
  // switches to the muscle-tier results above once the body map has an active selection. The
  // catalog is 1300+ exercises, so this pages 10 at a time instead of fetching it all at once —
  // fetchNextPage is triggered from the ScrollView's onScroll handler below once the user nears
  // the bottom of what's currently loaded.
  const allExercisesQuery = useInfiniteQuery({
    queryKey: ["exercises-all"],
    queryFn: ({ pageParam }) => exerciseService.search({}, pageParam, EXERCISE_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.last ? undefined : lastPage.number + 1),
    enabled: !hasSelection,
  });
  const allExercises = useMemo(
    () => allExercisesQuery.data?.pages.flatMap((page) => page.content) ?? [],
    [allExercisesQuery.data],
  );

  const { onScroll: onHeaderScroll, hideProgress } = useHeaderScrollVisibility();

  const SCROLL_END_THRESHOLD = 240;
  const onExercisesScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onHeaderScroll(event);
    if (hasSelection || !allExercisesQuery.hasNextPage || allExercisesQuery.isFetchingNextPage) return;
    const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
    const distanceToBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    if (distanceToBottom < SCROLL_END_THRESHOLD) {
      allExercisesQuery.fetchNextPage();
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

  const detailQuery = useQuery({
    queryKey: ["exercise", selectedExerciseId],
    queryFn: () => exerciseService.getDetail(selectedExerciseId as string),
    enabled: mode === "detail" && !!selectedExerciseId,
  });

  const allMuscles = musclesQuery.data ?? [];
  const muscleLeaves = allMuscles.filter((m) => m.parentCode !== null);
  const muscleName = (code: string) => allMuscles.find((m) => m.code === code)?.name ?? code;

  const openDetail = (exercise: ExerciseSummary) => {
    setSelectedExerciseId(exercise.id);
    setMode("detail");
  };

  // The floating pill nav only fits the browsing list — detail and create have their own
  // full-width layouts, so hide it there.
  // Also disable the swipe-between-tabs gesture outside "list" mode - otherwise a stray
  // horizontal swipe while editing/mid-session could throw the user onto another tab and
  // lose their place.
  useEffect(() => {
    navigation.setOptions({
      tabBarStyle: mode === "list" ? undefined : { display: "none" },
      swipeEnabled: mode === "list",
    });
  }, [mode, navigation]);

  if (mode === "detail") {
    return (
      <ExerciseDetailView
        exerciseId={selectedExerciseId}
        detail={detailQuery.data}
        isLoading={detailQuery.isLoading}
        muscles={allMuscles}
        muscleName={muscleName}
        onBack={() => setMode("list")}
      />
    );
  }

  if (mode === "create") {
    return (
      <CreateExerciseForm
        muscles={muscleLeaves}
        onCancel={() => setMode("list")}
        onCreated={() => {
          queryClient.invalidateQueries({ queryKey: ["exercises"] });
          setMode("list");
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <View
        style={[
          styles.listHeader,
          { backgroundColor: tokens.surface, borderBottomColor: tokens.separator, paddingTop: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE },
        ]}>
        <Pressable
          onPress={() => setShowNameSearch(true)}
          style={({ pressed }) => [
            styles.searchBarFull,
            { backgroundColor: tokens.surfaceSecondary },
            pressed && styles.pressed,
          ]}>
          <Ionicons name="search" size={16} color={tokens.textSecondary} />
          <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("exercises.searchByName")}</Text>
        </Pressable>
        <Text style={{ color: tokens.textPrimary, ...typography.largeTitle }}>{t("tabs.exercises")}</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE }]}
        onScroll={onExercisesScroll}
        scrollEventThrottle={16}>
        <BodyMap muscles={muscleLeaves} selection={selection} onToggle={toggleMuscle} view={bodyMapView} onViewChange={setBodyMapView} />

        <Button label={t("exercises.createCustom")} onPress={() => setMode("create")} style={styles.createButton} />

        <Text style={{ color: tokens.textSecondary, ...typography.caption, marginTop: spacing.sm }}>
          {t("exercises.allExercises")}
        </Text>

        {hasSelection ? (
          <>
            {muscleSearchQuery.isLoading && <ExerciseCardSkeletonGrid />}
            {muscleSearchQuery.data && muscleSearchQuery.data.length === 0 && (
              <EmptyState icon="search-outline" message={t("exercises.noResults")} />
            )}
            <View style={styles.exoList}>
              {muscleSearchQuery.data?.map((result, index) => (
                <FadeSlideIn key={result.exercise.id} index={index}>
                  <ExoCard exercise={result.exercise} onPress={() => openDetail(result.exercise)} />
                </FadeSlideIn>
              ))}
            </View>
          </>
        ) : (
          <>
            {allExercisesQuery.isLoading && <ExerciseCardSkeletonGrid />}
            {allExercisesQuery.data && allExercises.length === 0 && (
              <EmptyState icon="search-outline" message={t("exercises.noResults")} />
            )}
            <View style={styles.exoList}>
              {allExercises.map((exercise, index) => (
                <FadeSlideIn key={exercise.id} index={index % EXERCISE_PAGE_SIZE}>
                  <ExoCard exercise={exercise} onPress={() => openDetail(exercise)} />
                </FadeSlideIn>
              ))}
            </View>
            {allExercisesQuery.isFetchingNextPage && (
              <View style={styles.loadMoreRow}>
                <RibbonLoader size={32} />
              </View>
            )}
          </>
        )}
      </ScrollView>

      <NameSearchModal
        visible={showNameSearch}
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
      <ProfileHeaderButton hideProgress={hideProgress} />
    </View>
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
  const { tokens } = useTheme();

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
      <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500", flex: 1 }}>
        {exercise.name}
      </Text>
    </Pressable>
  );
}

function NameSearchModal({
  visible,
  muscles,
  onClose,
  onSelect,
  onCreateExercise,
}: {
  visible: boolean;
  muscles: Muscle[];
  onClose: () => void;
  onSelect: (exercise: ExerciseSummary) => void;
  onCreateExercise: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [searchText, setSearchText] = useState("");

  const matchedCodes = useMemo(() => resolveMuscleCodes(muscles, searchText), [muscles, searchText]);

  const resultsQuery = useQuery({
    queryKey: ["exercises-name-search", matchedCodes],
    queryFn: () => exerciseService.searchByMuscles(matchedCodes, []),
    enabled: visible && matchedCodes.length > 0,
  });

  const muscleName = (code: string) => muscles.find((m) => m.code === code)?.name ?? code;
  const muscleSummary = (result: MuscleSearchResult) => result.exercise.muscles.map((m) => muscleName(m.muscleCode)).join(" · ");

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.modalCard, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          <View style={styles.modalHeaderRow}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("exercises.searchByName")}</Text>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={[styles.closeButton, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name="close" size={16} color={tokens.textPrimary} />
            </Pressable>
          </View>

          <View style={[styles.searchField, { backgroundColor: tokens.groupedBackground, borderColor: tokens.separator }]}>
            <Ionicons name="search" size={16} color={tokens.textSecondary} />
            <TextInput
              style={[styles.searchFieldInput, { color: tokens.textPrimary }]}
              placeholder={t("exercises.searchMuscleNamePlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              value={searchText}
              onChangeText={setSearchText}
              autoFocus
            />
          </View>

          <ScrollView style={styles.modalResults}>
            {searchText.trim() === "" && <EmptyState icon="search-outline" message={t("exercises.searchEmptyHint")} />}
            {searchText.trim() !== "" && matchedCodes.length === 0 && <EmptyState icon="search-outline" message={t("exercises.noResults")} />}
            {resultsQuery.isLoading && <ExerciseRowSkeletonList />}
            {resultsQuery.data && resultsQuery.data.length === 0 && matchedCodes.length > 0 && (
              <EmptyState icon="search-outline" message={t("exercises.noResults")} />
            )}
            {resultsQuery.data?.map((result) => (
              <Pressable
                key={result.exercise.id}
                onPress={() => onSelect(result.exercise)}
                style={({ pressed }) => [
                  styles.resultRow,
                  { backgroundColor: tokens.surfaceSecondary },
                  pressed && styles.pressed,
                ]}>
                <View style={styles.resultText}>
                  <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }}>
                    {result.exercise.name}
                  </Text>
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{muscleSummary(result)}</Text>
                </View>
                <Text style={{ color: TIER_BADGE_COLOR, ...typography.caption }}>{t(TIER_LABEL_KEYS[result.matchTier])}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {resultsQuery.data && resultsQuery.data.length > 0 && (
            <Text style={{ color: tokens.textSecondary, ...typography.caption, marginBottom: spacing.md }}>
              {t("exercises.matchSortCaption")}
            </Text>
          )}

          <Button label={t("exercises.createCustom")} onPress={onCreateExercise} style={styles.topButton} />
        </View>
      </View>
    </Modal>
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
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  // Hook must run unconditionally (before the `detail &&` early branch below) — Rules of Hooks.
  const [muscleView, setMuscleView] = useState<BodyMapView>("front");

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.groupedBackground }]}
      contentContainerStyle={{ paddingTop: insets.top + spacing.md }}>
      <Pressable
        onPress={onBack}
        style={({ pressed }) => [styles.backPill, { backgroundColor: tokens.surface, borderColor: tokens.surfaceSecondary }, pressed && { opacity: 0.85 }]}>
        <Ionicons name="chevron-back" size={16} color={tokens.textPrimary} />
        <Text style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: "500" }}>{t("exercises.back")}</Text>
      </Pressable>

      {isLoading && <LoadingState message={t("common.loading")} />}

      {detail && (
        <FadeSlideIn index={0}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{detail.name}</Text>
          {detail.description && (
            <Text style={{ color: tokens.textSecondary, ...typography.callout, marginTop: spacing.xs, lineHeight: 20 }}>
              {detail.description}
            </Text>
          )}

          {/* Third-party media (Gym visual, via hasaneyldrm/exercises-dataset), kept at its
              original resolution (never upscaled). The video (an animated GIF) is what the user
              actually wants to see when opening an exercise (item 11), so it's shown as the single
              hero image whenever available; the still photo is only a fallback for exercises whose
              video didn't import. Its attribution caption moves to the very bottom of the page (see
              below) rather than sitting right under the media, per item 11 - but it's still always
              shown somewhere, which the media's redistribution terms require (018-exercise-media.yaml).
              Framed in its own card (was a bare floating image on the screen background) so it reads
              as a distinct block instead of blending into the page - part of the "polish" pass on
              this screen's spacing/hierarchy. */}
          {(detail.videoUrl || detail.photoUrl) && (
            <View style={[styles.mediaBlock, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
              <Image source={{ uri: (detail.videoUrl ?? detail.photoUrl) as string }} style={styles.mediaHeroImage} resizeMode="contain" />
            </View>
          )}

          <Button
            label={t("exercises.viewPerformance")}
            variant="secondary"
            onPress={() => navigateToExercisePerformance(detail.id, detail.name)}
            style={{ marginTop: spacing.md }}
          />

          <Text style={[styles.label, { color: tokens.textSecondary }]}>{t("exercises.muscles")}</Text>
          <WorkoutMuscleVisualization
            muscles={muscles}
            targetedMuscleCodes={detail.muscles.map((m) => m.muscleCode)}
            view={muscleView}
            onViewChange={setMuscleView}
          />
          <Text style={{ color: tokens.textTertiary, ...typography.caption, marginTop: spacing.xs }}>
            {t("exercises.muscleVisualizationHint")}
          </Text>
          <Card style={{ marginTop: spacing.sm, gap: 0 }}>
            {detail.muscles.map((m, index) => {
              const isPrimary = m.role === "PRIMARY";
              return (
                <View key={m.muscleCode}>
                  {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
                  <View style={styles.muscleRoleRow}>
                    <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: isPrimary ? "600" : "400", flex: 1 }}>
                      {muscleName(m.muscleCode)}
                    </Text>
                    <View
                      style={[
                        styles.muscleRoleBadge,
                        { backgroundColor: isPrimary ? tokens.accent : tokens.surfaceSecondary },
                      ]}>
                      <Text style={{ color: isPrimary ? tokens.onAccent : tokens.textSecondary, fontSize: 11, fontWeight: "600" }}>
                        {isPrimary ? t("exercises.primary") : t("exercises.secondary")}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </Card>

          {detail.instructions && (
            <>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>{t("exercises.description")}</Text>
              <Text style={{ color: tokens.textPrimary, ...typography.callout, lineHeight: 21 }}>{detail.instructions}</Text>
            </>
          )}

          {detail.mediaAttribution && (
            <Text style={{ color: tokens.textTertiary, fontSize: 10, marginTop: spacing.lg, textAlign: "center" }}>
              {detail.mediaAttribution}
            </Text>
          )}
        </FadeSlideIn>
      )}
    </ScrollView>
  );
}

function CreateExerciseForm({
  muscles,
  onCancel,
  onCreated,
}: {
  muscles: Muscle[];
  onCancel: () => void;
  onCreated: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const [name, setName] = useState("");
  const [bodyMapView, setBodyMapView] = useState<BodyMapView>("front");
  const [selection, setSelection] = useState<Record<string, MuscleSelectionState>>({});
  const [bodyweight, setBodyweight] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [photoLocalUri, setPhotoLocalUri] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [videoLocalUri, setVideoLocalUri] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [mediaUploading, setMediaUploading] = useState<"photo" | "video" | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (input: CreateExerciseInput) => exerciseService.create(input),
    onSuccess: onCreated,
  });

  const handlePickPhoto = async () => {
    const picked = await pickImageFromLibrary();
    if (!picked) return;
    setMediaError(null);
    setPhotoLocalUri(picked.uri);
    setMediaUploading("photo");
    try {
      setPhotoUrl(await mediaService.upload(picked));
    } catch {
      setPhotoLocalUri(null);
      setMediaError(t("exercises.mediaUploadError"));
    } finally {
      setMediaUploading(null);
    }
  };

  const handlePickVideo = async () => {
    const picked = await pickVideoOrGifFromLibrary();
    if (!picked) return;
    setMediaError(null);
    setVideoLocalUri(picked.uri);
    setMediaUploading("video");
    try {
      setVideoUrl(await mediaService.upload(picked));
    } catch {
      setVideoLocalUri(null);
      setMediaError(t("exercises.mediaUploadError"));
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

      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: spacing.xl }}>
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

        <View style={styles.muscleSectionHeader}>
          <View>
            <Text style={{ color: tokens.textPrimary, ...typography.body, fontWeight: "500" }}>{t("exercises.muscles")}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("exercises.muscleSelectorHint")}</Text>
          </View>
          <View style={[styles.countPill, { backgroundColor: tokens.surfaceSecondary }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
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
          <Switch
            value={bodyweight}
            onValueChange={setBodyweight}
            // Same fix as PrivacyTab's consent switches: an explicit thumbColor per state so the
            // thumb never blends into a same-toned track (notably the near-white "on" track in
            // dark mode against the OS-default light thumb).
            trackColor={{ false: tokens.surfaceSecondary, true: tokens.accent }}
            thumbColor={bodyweight ? tokens.onAccent : tokens.surface}
          />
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
  mediaBlock: {
    alignItems: "center",
    marginTop: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.lg,
  },
  mediaHeroImage: { width: 220, height: 220, borderRadius: radius.md },
  muscleRoleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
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
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  modalCard: { width: "88%", maxHeight: "75%", borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg },
  modalHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md },
  closeButton: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  searchField: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 42,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  searchFieldInput: { flex: 1, fontSize: typography.body.fontSize },
  modalResults: { marginBottom: spacing.sm },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radius.md,
    padding: 11,
    marginBottom: spacing.sm,
  },
  resultText: { gap: 2, flexShrink: 1 },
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
    letterSpacing: 0.4,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    textTransform: "uppercase",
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
  backButton: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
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
  mediaPickerThumb: { width: 44, height: 44, borderRadius: radius.sm },
  mediaPickerThumbPlaceholder: { alignItems: "center", justifyContent: "center" },
});
