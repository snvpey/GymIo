import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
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
import { radius, spacing, typography, withAlpha } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { SwitchLoader } from "@/components/motion/SwitchLoader";
import { showAlert } from "@/utils/alert";
import { ExerciseSummary, exerciseService } from "@/services/exerciseService";
import { workoutService } from "@/services/workoutService";
import {
  ExampleTheme,
  WorkoutExample,
  buildWorkoutFromExample,
  examplesByTheme,
  examplesInDisplayOrder,
  WORKOUT_EXAMPLES,
} from "./workoutExamples";
import { workoutMetaLine } from "./workoutFormat";
import { exerciseDisplayName } from "@/i18n/catalogNames";
import { BigCard, CardRow } from "@/components/cards/CardRow";
import { MEDIA_BACKDROP, rowIconColor } from "@/theme/fixedColors";

const ALL_EXAMPLE_CODES = Array.from(new Set(WORKOUT_EXAMPLES.flatMap((example) => example.exercises.map((e) => e.code))));

type IconName = React.ComponentProps<typeof Ionicons>["name"];

export const THEME_ICONS: Record<ExampleTheme, IconName> = {
  start: "rocket-outline",
  gym: "barbell-outline",
  core: "grid-outline",
  home: "home-outline",
};

/**
 * "Exemples" tab of Workouts (GYM-150, Basic-Fit "Examples"): ready-made workouts added to "Mes
 * workouts" with one tap on "+". Also what a brand-new user lands on (GYM-149), with a heading
 * that says where to start. GYM-227: one horizontal row of big cards per theme; the chevron opens
 * the theme's vertical list, where tapping a row unfolds its exercises, and a card opens that list
 * with its workout unfolded.
 */
/**
 * GYM-242: the exercises of every example in one request (names, thumbnails and the ids needed to
 * create the workout). Same query as the list, so Home and Workouts share the cache.
 */
export function useExampleExercises() {
  const exercisesQuery = useQuery({
    queryKey: ["workout-examples-exercises"],
    queryFn: () => exerciseService.getByCodes(ALL_EXAMPLE_CODES),
    staleTime: 60 * 60 * 1000,
  });
  const byCode = useMemo(
    () => new Map((exercisesQuery.data ?? []).map((exercise) => [exercise.code, exercise])),
    [exercisesQuery.data],
  );
  return { byCode, isLoading: exercisesQuery.isLoading };
}

export function WorkoutExamplesList({
  firstTime,
  contentPaddingBottom,
  onScroll,
  onAdded,
  openExample,
}: {
  /** No workout yet: the list leads with "start here" instead of the neutral intro. */
  firstTime: boolean;
  contentPaddingBottom: number;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onAdded: () => void;
  /** GYM-242: a workout to show unfolded in its theme's list (opened from Home); a new object each time. */
  openExample?: { key: string } | null;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const groups = useMemo(() => examplesByTheme(examplesInDisplayOrder()), []);
  const [open, setOpen] = useState<{ theme: ExampleTheme; example: string | null } | null>(null);
  useEffect(() => {
    if (!openExample) return;
    const example = WORKOUT_EXAMPLES.find((e) => e.key === openExample.key);
    if (example) setOpen({ theme: example.theme, example: example.key });
  }, [openExample]);
  // Kept here so a workout added from its card still shows as added in the theme's list.
  const [addedKeys, setAddedKeys] = useState<ReadonlySet<string>>(new Set());
  const markAdded = (key: string) => {
    setAddedKeys((current) => new Set(current).add(key));
    onAdded();
  };

  // One request for every example's exercises: names and thumbnails when a row unfolds, and the
  // ids needed to create the workout without a second round trip.
  const { byCode, isLoading: resolvingExercises } = useExampleExercises();

  const openGroup = open ? groups.find((group) => group.theme === open.theme) : undefined;
  if (open && openGroup) {
    return (
      <FlatList
        testID={`examples-theme-${open.theme}`}
        data={openGroup.examples}
        keyExtractor={(example) => example.key}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.list, { paddingBottom: contentPaddingBottom }]}
        ListHeaderComponent={
          <View style={styles.intro}>
            <Pressable
              testID="examples-theme-back"
              onPress={() => setOpen(null)}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
              <Ionicons name="chevron-back" size={20} color={tokens.textSecondary} />
              <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t("workouts.back")}</Text>
            </Pressable>
            <Text style={[styles.introTitle, { color: tokens.textPrimary }]}>{t(`workouts.exampleThemes.${open.theme}`)}</Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <FadeSlideIn index={index}>
            <ExampleRow
              example={item}
              byCode={byCode}
              resolving={resolvingExercises}
              initiallyExpanded={item.key === open.example}
              added={addedKeys.has(item.key)}
              onAdded={() => markAdded(item.key)}
            />
          </FadeSlideIn>
        )}
      />
    );
  }

  return (
    <FlatList
      data={groups}
      keyExtractor={(group) => group.theme}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={[styles.list, styles.rows, { paddingBottom: contentPaddingBottom }]}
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
          <CardRow
            testID={`examples-row-${item.theme}`}
            title={t(`workouts.exampleThemes.${item.theme}`)}
            description={t(`workouts.exampleThemes.${item.theme}Description`)}
            icon={THEME_ICONS[item.theme]}
            iconColor={rowIconColor(index)}
            countLabel={t("cards.workoutsCount", { count: item.examples.length })}
            onOpen={() => setOpen({ theme: item.theme, example: null })}
            data={item.examples}
            keyExtractor={(example) => example.key}
            renderCard={(example) => (
              <ExampleCard
                example={example}
                byCode={byCode}
                themeIcon={THEME_ICONS[item.theme]}
                themeColor={rowIconColor(index)}
                added={addedKeys.has(example.key)}
                onAdded={() => markAdded(example.key)}
                onOpen={() => setOpen({ theme: item.theme, example: example.key })}
              />
            )}
          />
        </FadeSlideIn>
      )}
    />
  );
}

/** "Débutant · 40 min": what is known about the example, nothing when nothing is (GYM-227). */
export function exampleInfoLine(example: WorkoutExample, t: (key: string, options?: Record<string, unknown>) => string): string | null {
  const parts: string[] = [];
  if (example.beginnerFriendly) parts.push(t("workouts.exampleLevelBeginner"));
  if (example.estimatedDurationMinutes > 0) parts.push(t("workouts.metaMinutes", { count: example.estimatedDurationMinutes }));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** Adds the example to "Mes workouts" as a normal workout (GYM-150). */
function useAddExample(example: WorkoutExample, byCode: Map<string, ExerciseSummary>, onAdded: () => void) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const name = t(example.nameKey);
  return useMutation({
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
      onAdded();
    },
    onError: () => showAlert(t("workouts.exampleAddError")),
  });
}

function AddExampleButton({
  example,
  added,
  pending,
  onPress,
}: {
  example: WorkoutExample;
  added: boolean;
  pending: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const name = t(example.nameKey);
  const morph = useRef(new Animated.Value(added ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) {
      morph.setValue(added ? 1 : 0);
      return;
    }
    Animated.spring(morph, { toValue: added ? 1 : 0, damping: 10, stiffness: 220, useNativeDriver: true }).start();
  }, [added, reducedMotion, morph]);
  const iconScale = morph.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.6, 1] });
  const iconRotate = morph.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] });
  return (
    <Pressable
      testID={`example-add-${example.key}`}
      onPress={() => !added && !pending && onPress()}
      disabled={added}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={added ? t("workouts.exampleAdded") : t("workouts.exampleAdd", { name })}
      style={[styles.addButton, { backgroundColor: added ? tokens.surfaceSecondary : tokens.accent }]}>
      {pending ? (
        <SwitchLoader color={tokens.onAccent} background={tokens.accent} size={18} />
      ) : (
        // GYM-236: the + turns into the check with a small turn and pop once the workout is added.
        <Animated.View style={{ transform: [{ scale: iconScale }, { rotate: iconRotate }] }}>
          <Ionicons name={added ? "checkmark" : "add"} size={20} color={added ? tokens.positive : tokens.onAccent} />
        </Animated.View>
      )}
    </Pressable>
  );
}

export function ExampleCard({
  example,
  byCode,
  themeIcon,
  themeColor,
  added,
  onAdded,
  onOpen,
}: {
  example: WorkoutExample;
  byCode: Map<string, ExerciseSummary>;
  themeIcon: IconName;
  /** GYM-236: the theme's color, behind the icon of a card without photo. */
  themeColor: string;
  added: boolean;
  onAdded: () => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const addMutation = useAddExample(example, byCode, onAdded);
  // The visual is the photo of the first exercise that has one, from the GymIo catalog.
  const photoUrl = example.exercises.map((item) => byCode.get(item.code)?.photoUrl).find((url) => !!url);
  const info = exampleInfoLine(example, t);

  return (
    <BigCard
      testID={`example-card-${example.key}`}
      title={t(example.nameKey)}
      info={info ? { icon: "time-outline", text: info } : null}
      onPress={onOpen}
      media={
        photoUrl ? (
          <View style={[styles.cardMedia, { backgroundColor: MEDIA_BACKDROP }]}>
            <Image source={{ uri: photoUrl }} style={styles.cardImage} resizeMode="contain" />
          </View>
        ) : (
          <View testID={`example-card-placeholder-${example.key}`} style={[styles.cardMedia, { backgroundColor: withAlpha(themeColor, 0.16) }]}>
            <Ionicons name={themeIcon} size={40} color={themeColor} />
          </View>
        )
      }
      accessory={<AddExampleButton example={example} added={added} pending={addMutation.isPending} onPress={() => addMutation.mutate()} />}
    />
  );
}

function ExampleRow({
  example,
  byCode,
  resolving,
  initiallyExpanded,
  added,
  onAdded,
}: {
  example: WorkoutExample;
  byCode: Map<string, ExerciseSummary>;
  resolving: boolean;
  initiallyExpanded: boolean;
  added: boolean;
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const name = t(example.nameKey);
  const addMutation = useAddExample(example, byCode, onAdded);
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
        <AddExampleButton example={example} added={added} pending={addMutation.isPending} onPress={() => addMutation.mutate()} />
      </Pressable>

      {expanded && (
        <View testID={`example-exercises-${example.key}`} style={[styles.exercises, { borderTopColor: tokens.separator }]}>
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
  rows: { gap: spacing.xl },
  back: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start", minHeight: 44 },
  cardMedia: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  cardImage: { width: "100%", height: "100%" },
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
