// GYM-206: one horizontal row per muscle group, the title opens the group, cards show name and
// equipment, and an empty "Mes exercices perso" offers to create an exercise.
import React from "react";
import { FlatList } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import "@/i18n";
import fr from "@/i18n/fr-FR";
import { ThemeProvider } from "@/theme/ThemeProvider";
import type { ExerciseSummary, MuscleTarget } from "@/services/exerciseService";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));

import { ExerciseSections, ROW_PREVIEW_SIZE } from "../ExerciseSections";

function exercise(code: string, name: string, muscles: MuscleTarget[], systemExercise = true): ExerciseSummary {
  return {
    id: code,
    code,
    name,
    systemExercise,
    movementType: null,
    measurementProfiles: ["WEIGHTED_REPS"],
    muscles,
    photoUrl: null,
    videoUrl: null,
    mediaAttribution: null,
  };
}

const chest = (n: number) => exercise(`OG_${1000 + n}_DUMBBELL_FLY_${n}`, `Écarté ${n}`, [{ muscleCode: "CHEST", role: "PRIMARY" }]);
const squat = exercise("OG_0043_BARBELL_FULL_SQUAT", "Squat barre", [{ muscleCode: "QUADRICEPS", role: "PRIMARY" }]);

function renderSections(props: Partial<React.ComponentProps<typeof ExerciseSections>> = {}) {
  const handlers = { onOpenGroup: jest.fn(), onPressExercise: jest.fn(), onCreateExercise: jest.fn() };
  const screen = render(
    <ThemeProvider>
      <ExerciseSections catalog={[chest(1), squat]} own={[]} {...handlers} {...props} />
    </ThemeProvider>,
  );
  return { ...screen, ...handlers };
}

describe("ExerciseSections", () => {
  it("shows a section per non-empty group with its cards and equipment", () => {
    const { getByText, queryByText } = renderSections();
    expect(getByText(fr.exercises.muscleGroups.CHEST)).toBeTruthy();
    expect(getByText(fr.exercises.muscleGroups.LEGS)).toBeTruthy();
    expect(queryByText(fr.exercises.muscleGroups.ABS)).toBeNull();
    expect(getByText("Squat barre")).toBeTruthy();
    expect(getByText(fr.exercises.equipment.barbell)).toBeTruthy();
    expect(getByText(fr.exercises.equipment.dumbbell)).toBeTruthy();
  });

  it("opens the full group list from the section title and the detail from a card", () => {
    const { getByText, onOpenGroup, onPressExercise } = renderSections();
    fireEvent.press(getByText(fr.exercises.muscleGroups.LEGS));
    expect(onOpenGroup).toHaveBeenCalledWith("LEGS");
    fireEvent.press(getByText("Squat barre"));
    expect(onPressExercise).toHaveBeenCalledWith(squat);
  });

  it("starts a row with its first cards and loads the next ones at its end (GYM-207)", () => {
    const many = Array.from({ length: ROW_PREVIEW_SIZE + 5 }, (_, i) => chest(i));
    const { queryByText, queryByTestId, UNSAFE_getAllByType } = renderSections({ catalog: many });
    expect(queryByText(`Écarté ${ROW_PREVIEW_SIZE - 1}`)).toBeTruthy();
    expect(queryByText(`Écarté ${ROW_PREVIEW_SIZE}`)).toBeNull();
    expect(queryByTestId("progressive-loader")).toBeTruthy();

    const chestRow = UNSAFE_getAllByType(FlatList)[0];
    act(() => {
      chestRow.props.onEndReached({ distanceFromEnd: 0 });
      chestRow.props.onEndReached({ distanceFromEnd: 0 });
    });
    // The next page brings the five left into the row and the loader goes away.
    expect(UNSAFE_getAllByType(FlatList)[0].props.data).toHaveLength(ROW_PREVIEW_SIZE + 5);
    expect(queryByTestId("progressive-loader")).toBeNull();
  });

  it("offers to create an exercise when the user has none", () => {
    const { getByText, onCreateExercise } = renderSections();
    expect(getByText(fr.exercises.myExercises)).toBeTruthy();
    fireEvent.press(getByText(fr.exercises.createExercise));
    expect(onCreateExercise).toHaveBeenCalled();
  });

  it("lists the user's own exercises last, openable like a group", () => {
    const mine = exercise("CUSTOM_1", "Mon exo", [{ muscleCode: "CHEST", role: "PRIMARY" }], false);
    const { getByText, queryByText, onOpenGroup } = renderSections({ own: [mine] });
    expect(getByText("Mon exo")).toBeTruthy();
    expect(queryByText(fr.exercises.createExercise)).toBeNull();
    fireEvent.press(getByText(fr.exercises.myExercises));
    expect(onOpenGroup).toHaveBeenCalledWith("OWN");
  });
});

describe("ExerciseSections rows (GYM-227)", () => {
  it("gives each row its description and leaves out empty groups", () => {
    const { getByText, queryByTestId, getByTestId } = renderSections();
    expect(getByText(fr.exercises.groupDescriptions.CHEST)).toBeTruthy();
    expect(getByText(fr.exercises.groupDescriptions.LEGS)).toBeTruthy();
    expect(getByTestId("exercise-row-CHEST")).toBeTruthy();
    expect(queryByTestId("exercise-row-ABS")).toBeNull();
  });
});
