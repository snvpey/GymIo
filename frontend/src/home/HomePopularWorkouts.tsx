import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { CardRow } from "@/components/cards/CardRow";
import { rowIconColor } from "@/theme/fixedColors";
import { ExampleCard, THEME_ICONS, useExampleExercises } from "@/workouts/WorkoutExamplesList";
import { EXAMPLE_THEMES, WorkoutExample, examplesInDisplayOrder } from "@/workouts/workoutExamples";

/** How many ready-made workouts the Home row shows; the header opens all of them. */
export const POPULAR_WORKOUTS_LIMIT = 6;

/** GYM-242: the ready-made workouts shown first, beginner-friendly ones leading (no usage data yet). */
export function popularExamples(examples: readonly WorkoutExample[] = examplesInDisplayOrder()): WorkoutExample[] {
  return examples.slice(0, POPULAR_WORKOUTS_LIMIT);
}

/**
 * GYM-242 (follow-up of GYM-226): « Workouts tout prêts populaires » on Home, GymIo's take on
 * Strava's race and event rows. A row of big cards (GYM-227): the card opens the workout unfolded
 * in Workouts > Tout prêts, « + » adds it to Mes workouts, the header opens Tout prêts. Hidden
 * when there is no ready-made workout.
 */
export function HomePopularWorkouts({ examples }: { examples?: readonly WorkoutExample[] }) {
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const data = useMemo(() => popularExamples(examples ?? examplesInDisplayOrder()), [examples]);
  const { byCode } = useExampleExercises();
  const [addedKeys, setAddedKeys] = useState<ReadonlySet<string>>(new Set());

  if (data.length === 0) return null;

  return (
    <CardRow
      testID="home-popular-workouts"
      title={t("home.popularWorkoutsTitle")}
      description={t("home.popularWorkoutsSubtitle")}
      icon="flash"
      iconColor={rowIconColor(1)}
      countLabel={t("cards.workoutsCount", { count: data.length })}
      onOpen={() => navigation.navigate("Workouts", { intent: "examples" })}
      data={data}
      keyExtractor={(example) => example.key}
      renderCard={(example) => (
        <ExampleCard
          example={example}
          byCode={byCode}
          themeIcon={THEME_ICONS[example.theme]}
          themeColor={rowIconColor(EXAMPLE_THEMES.indexOf(example.theme))}
          added={addedKeys.has(example.key)}
          onAdded={() => setAddedKeys((current) => new Set(current).add(example.key))}
          onOpen={() => navigation.navigate("Workouts", { intent: "examples", exampleKey: example.key })}
        />
      )}
    />
  );
}
