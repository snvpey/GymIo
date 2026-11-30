import React, { useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { BodyMap, BodyMapView, MuscleSelectionState } from "@/components/BodyMap";
import { MAIN_COLOR, nextSelectionState, SUB_COLOR } from "@/components/body3d/bodyModel";
import { RibbonLoader } from "@/components/RibbonLoader";
import { ExerciseSummary } from "@/services/exerciseService";
import { Muscle } from "@/services/muscleService";
import { ExerciseSearchResult, useExerciseSearch } from "@/exercises/exerciseSearch";

// Exercise search inside the workout form, same tools as the Exercises tab: type an exercise or a
// muscle name, pick muscle groups on the body (tap once = primary, twice = secondary), or both
// (muscle group + name). Each result has an add button; a custom exercise can be created from here.

const PAGE = 15;

const TIER_LABEL_KEYS: Record<number, string> = {
  1: "exercises.matchTier1",
  2: "exercises.matchTier2",
  3: "exercises.matchTier3",
  4: "exercises.matchTier4",
  5: "exercises.matchTier5",
};
const TIER_BADGE_COLOR = "#F5B84B";

export function ExercisePicker({
  muscles,
  addedExerciseIds,
  onAdd,
  onCreateCustom,
}: {
  /** Every muscle (leaves and top-level groups), for names and typed muscle search. */
  muscles: Muscle[];
  addedExerciseIds: ReadonlySet<string>;
  onAdd: (exercise: ExerciseSummary) => void;
  onCreateCustom: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [text, setText] = useState("");
  const [selection, setSelection] = useState<Record<string, MuscleSelectionState>>({});
  const [showBody, setShowBody] = useState(false);
  const [bodyView, setBodyView] = useState<BodyMapView>("front");
  const [limit, setLimit] = useState(PAGE);

  const muscleLeaves = useMemo(() => muscles.filter((m) => m.parentCode !== null), [muscles]);
  const muscleName = (code: string) => muscles.find((m) => m.code === code)?.name ?? code;
  const { results, isLoading, hasQuery, hasSelection } = useExerciseSearch({ text, selection, muscles });

  const toggleMuscle = (code: string) => {
    setLimit(PAGE);
    setSelection((current) => {
      const next = { ...current };
      const state = nextSelectionState(next[code]);
      if (state === "none") delete next[code];
      else next[code] = state;
      return next;
    });
  };

  const selectedEntries = Object.entries(selection);

  return (
    <View style={{ gap: spacing.md }}>
      <View style={[styles.searchRow, { backgroundColor: tokens.surfaceSecondary }]}>
        <Ionicons name="search" size={17} color={tokens.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: tokens.textPrimary }]}
          placeholder={t("workouts.pickerSearchPlaceholder")}
          placeholderTextColor={tokens.textSecondary}
          value={text}
          onChangeText={(value) => {
            setText(value);
            setLimit(PAGE);
          }}
          autoCorrect={false}
        />
        {text.length > 0 && (
          <Pressable onPress={() => setText("")} hitSlop={8} accessibilityLabel={t("workouts.pickerClear")}>
            <Ionicons name="close-circle" size={17} color={tokens.textTertiary} />
          </Pressable>
        )}
      </View>

      <Pressable
        onPress={() => setShowBody((v) => !v)}
        style={({ pressed }) => [styles.filterToggle, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
        <Ionicons name="body-outline" size={18} color={tokens.textPrimary} />
        <Text style={{ color: tokens.textPrimary, ...typography.callout, flex: 1 }}>{t("workouts.pickerFilterByMuscle")}</Text>
        {hasSelection && (
          <View style={[styles.countPill, { backgroundColor: tokens.surfaceSecondary }]}>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{selectedEntries.length}</Text>
          </View>
        )}
        <Ionicons name={showBody ? "chevron-up" : "chevron-down"} size={18} color={tokens.textSecondary} />
      </Pressable>

      {showBody && <BodyMap muscles={muscleLeaves} selection={selection} onToggle={toggleMuscle} view={bodyView} onViewChange={setBodyView} />}

      {hasSelection && (
        <View style={styles.chipRow}>
          {selectedEntries.map(([code, state]) => (
            <Pressable
              key={code}
              onPress={() => toggleMuscle(code)}
              style={[styles.chip, { backgroundColor: tokens.surfaceSecondary }]}>
              <View style={[styles.chipDot, { backgroundColor: state === "main" ? MAIN_COLOR : SUB_COLOR }]} />
              <Text style={{ color: tokens.textPrimary, ...typography.caption }}>{muscleName(code)}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setSelection({})} hitSlop={6}>
            <Text style={{ color: tokens.accent, ...typography.caption }}>{t("workouts.pickerClear")}</Text>
          </Pressable>
        </View>
      )}

      {!hasQuery && <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("workouts.pickerEmptyHint")}</Text>}

      {hasQuery && isLoading && (
        <View style={styles.loadingRow}>
          <RibbonLoader size={28} />
        </View>
      )}

      {hasQuery && !isLoading && results.length === 0 && (
        <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("exercises.noResults")}</Text>
      )}

      {results.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          {results.slice(0, limit).map((result) => (
            <PickerRow
              key={result.exercise.id}
              result={result}
              added={addedExerciseIds.has(result.exercise.id)}
              muscleName={muscleName}
              onAdd={() => onAdd(result.exercise)}
            />
          ))}
          {results.length > limit && (
            <Pressable onPress={() => setLimit((l) => l + PAGE)} style={styles.moreRow} hitSlop={6}>
              <Text style={{ color: tokens.accent, ...typography.callout }}>
                {t("workouts.pickerShowMore", { count: results.length - limit })}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <Pressable
        onPress={onCreateCustom}
        accessibilityRole="button"
        style={({ pressed }) => [styles.createRow, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
        <Ionicons name="add-circle-outline" size={20} color={tokens.textPrimary} />
        <Text style={{ color: tokens.textPrimary, ...typography.body, flex: 1 }}>{t("exercises.createCustom")}</Text>
        <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
      </Pressable>
    </View>
  );
}

function PickerRow({
  result,
  added,
  muscleName,
  onAdd,
}: {
  result: ExerciseSearchResult;
  added: boolean;
  muscleName: (code: string) => string;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const { exercise, matchTier } = result;
  const primary = exercise.muscles.filter((m) => m.role === "PRIMARY").map((m) => muscleName(m.muscleCode));

  return (
    <Pressable
      onPress={onAdd}
      accessibilityRole="button"
      accessibilityLabel={t("workouts.pickerAddExercise", { name: exercise.name })}
      style={({ pressed }) => [styles.row, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
      <View style={styles.photo}>
        {exercise.photoUrl ? (
          <Image source={{ uri: exercise.photoUrl }} style={styles.photoImage} resizeMode="cover" />
        ) : (
          <View style={[styles.photoImage, styles.photoPlaceholder, { backgroundColor: tokens.surfaceSecondary }]}>
            <Ionicons name="barbell-outline" size={18} color={tokens.textTertiary} />
          </View>
        )}
      </View>
      <View style={styles.rowText}>
        <Text numberOfLines={2} style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "500" }}>
          {exercise.name}
        </Text>
        {primary.length > 0 && (
          <Text numberOfLines={1} style={{ color: tokens.textSecondary, ...typography.caption }}>
            {primary.join(" · ")}
          </Text>
        )}
        {matchTier != null && (
          <Text style={{ color: TIER_BADGE_COLOR, ...typography.caption }}>{t(TIER_LABEL_KEYS[matchTier])}</Text>
        )}
      </View>
      <View style={[styles.addButton, { backgroundColor: added ? tokens.surfaceSecondary : tokens.accent }]}>
        <Ionicons name={added ? "checkmark" : "add"} size={18} color={added ? tokens.textPrimary : tokens.onAccent} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, height: 44, borderRadius: radius.md, paddingHorizontal: spacing.md },
  searchInput: { flex: 1, fontSize: 13 },
  filterToggle: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.md, paddingHorizontal: spacing.md, height: 44 },
  countPill: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  loadingRow: { alignItems: "center", paddingVertical: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, padding: spacing.sm },
  photo: { width: 48, height: 48, borderRadius: radius.md, overflow: "hidden" },
  photoImage: { width: "100%", height: "100%" },
  photoPlaceholder: { alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, gap: 2 },
  addButton: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  createRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 50, paddingHorizontal: spacing.lg, borderRadius: radius.lg },
  moreRow: { alignItems: "center", paddingVertical: spacing.sm },
  pressed: { opacity: 0.7 },
});
