import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { Body3DView } from "@/components/body3d/Body3DView";
import {
  MAIN_COLOR,
  MuscleSelectionState,
  selectableCodeForZone,
  selectionColors,
  SUB_COLOR,
} from "@/components/body3d/bodyModel";
import { Muscle } from "@/services/muscleService";
import { muscleDisplayName } from "@/i18n/catalogNames";

// Muscle selectors and visualizations, now on the 3D model (tools/body-model/v2) instead of the
// former 2D illustration. Same components and props as before, so the screens did not change:
// - a tap selects the whole muscle group under the finger (both sides, the entire zone);
// - the parent's onToggle keeps the cycle none -> main (primary, red) -> sub (secondary, orange)
//   -> none;
// - one finger turns the body, two fingers zoom and move the view;
// - `view` (front/back) turns the body, and turning it by hand reports the new side back.

export type { MuscleSelectionState };
export type BodyMapView = "front" | "back";

/** Stable default: a fresh [] per render would recolor the 3D view on every render. */
const NO_CODES: string[] = [];

function Legend() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  return (
    <View style={[styles.legend, { backgroundColor: tokens.surface, borderColor: tokens.separator, borderWidth: StyleSheet.hairlineWidth }]}>
      <View style={styles.legendRow}>
        <View style={[styles.legendDot, { backgroundColor: MAIN_COLOR, borderColor: MAIN_COLOR }]} />
        <Text style={[styles.legendLabel, { color: tokens.textPrimary }]}>{t("exercises.bodyMapLegendMain")}</Text>
      </View>
      <View style={styles.legendRow}>
        <View style={[styles.legendDot, { backgroundColor: SUB_COLOR, borderColor: SUB_COLOR }]} />
        <Text style={[styles.legendLabel, { color: tokens.textPrimary }]}>{t("exercises.bodyMapLegendSub")}</Text>
      </View>
    </View>
  );
}

/** Codes the screen offers, and the tap handler that turns a model zone into one of them. */
function useZoneSelection(muscles: Muscle[], onToggle: (code: string) => void) {
  const selectable = useMemo(() => new Set(muscles.map((m) => m.code)), [muscles]);
  const onPressMuscle = (zone: string | null) => {
    if (!zone) return;
    const code = selectableCodeForZone(zone, selectable);
    if (code) onToggle(code);
  };
  return { selectable, onPressMuscle };
}

/**
 * Full-size muscle selector (Exercises screen, workout builder): front/back toggle above, legend
 * over the model, hint below. Tapping a muscle cycles none -> main -> sub -> none.
 */
export function BodyMap({
  muscles,
  selection,
  onToggle,
  view,
  onViewChange,
}: {
  muscles: Muscle[];
  selection: Record<string, MuscleSelectionState>;
  onToggle: (code: string) => void;
  view: BodyMapView;
  onViewChange: (view: BodyMapView) => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const { selectable, onPressMuscle } = useZoneSelection(muscles, onToggle);
  const colors = useMemo(() => selectionColors(selection, selectable), [selection, selectable]);

  return (
    <View style={styles.block}>
      <Body3DView
        colors={colors}
        onPressMuscle={onPressMuscle}
        facing={view}
        onFacingChange={onViewChange}
        height={360}
        showHint={false}
        overlay={<Legend />}
      />
      <Text style={[styles.hint, { color: tokens.textTertiary }]}>{t("exercises.bodyMapHint")}</Text>
    </View>
  );
}

/**
 * Compact model for the create-exercise form, next to its own front/back toggle: no legend or
 * hint. Pinch to zoom stays available, the small size makes it useful there.
 */
export function BodySelectorThumbnail({
  muscles,
  selection,
  onToggle,
  view,
}: {
  muscles: Muscle[];
  selection: Record<string, MuscleSelectionState>;
  onToggle: (code: string) => void;
  view: BodyMapView;
}) {
  const { selectable, onPressMuscle } = useZoneSelection(muscles, onToggle);
  const colors = useMemo(() => selectionColors(selection, selectable), [selection, selectable]);
  return (
    <View style={styles.thumbnail}>
      <Body3DView
        colors={colors}
        onPressMuscle={onPressMuscle}
        facing={view}
        height={178}
        showFacingControl={false}
        showHint={false}
      />
    </View>
  );
}

/**
 * Read-only view of a workout's or an exercise's targeted muscles (Workouts detail/edit,
 * Exercises detail): targeted groups in the primary color. Tapping a muscle doesn't change the
 * selection, it shows the muscle's name and whether it is targeted.
 */
export function WorkoutMuscleVisualization({
  muscles,
  targetedMuscleCodes,
  secondaryMuscleCodes = NO_CODES,
  view,
  onViewChange,
  height = 280,
  showLegend = false,
}: {
  muscles: Muscle[];
  /** Primary muscles, in red. */
  targetedMuscleCodes: string[];
  /** Secondary muscles, in orange (exercise detail). */
  secondaryMuscleCodes?: string[];
  view: BodyMapView;
  onViewChange: (view: BodyMapView) => void;
  height?: number;
  showLegend?: boolean;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [tappedCode, setTappedCode] = useState<string | null>(null);

  const targetedSet = useMemo(
    () => new Set([...targetedMuscleCodes, ...secondaryMuscleCodes]),
    [targetedMuscleCodes, secondaryMuscleCodes],
  );
  const selectable = useMemo(() => new Set(muscles.map((m) => m.code)), [muscles]);
  const colors = useMemo(() => {
    const selection: Record<string, MuscleSelectionState> = {};
    secondaryMuscleCodes.forEach((code) => {
      selection[code] = "sub";
    });
    targetedMuscleCodes.forEach((code) => {
      selection[code] = "main";
    });
    return selectionColors(selection, selectable);
  }, [targetedMuscleCodes, secondaryMuscleCodes, selectable]);

  const muscleByCode = useMemo(() => new Map(muscles.map((m) => [m.code, m])), [muscles]);
  const tappedMuscle = tappedCode ? muscleByCode.get(tappedCode) : null;

  const onPressMuscle = (zone: string | null) => {
    const code = zone ? selectableCodeForZone(zone, selectable) : null;
    setTappedCode((current) => (code === null || current === code ? null : code));
  };

  return (
    <View>
      <Body3DView
        colors={colors}
        onPressMuscle={onPressMuscle}
        selectedCode={tappedCode}
        facing={view}
        onFacingChange={onViewChange}
        height={height}
        showHint={false}
        overlay={showLegend ? <Legend /> : undefined}
      />

      {tappedMuscle && (
        <View style={[styles.tappedMuscleBadge, { backgroundColor: tokens.surfaceSecondary }]}>
          <Text style={{ color: tokens.textPrimary, fontWeight: "600" }}>{muscleDisplayName(tappedMuscle.code, tappedMuscle.name)}</Text>
          <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
            {targetedSet.has(tappedMuscle.code) ? t("exercises.muscleVisualizationTargeted") : t("exercises.muscleVisualizationNotTargeted")}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {},
  thumbnail: { width: 112, height: 178, borderRadius: radius.md, overflow: "hidden" },
  hint: { fontSize: 12, textAlign: "center", marginTop: spacing.sm },
  legend: {
    position: "absolute",
    left: 12,
    bottom: 12,
    borderRadius: radius.md,
    padding: 8,
    gap: 5,
  },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 7, height: 7, borderRadius: radius.pill, borderWidth: 1.5 },
  legendLabel: { fontSize: 12 },
  tappedMuscleBadge: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginTop: spacing.sm, alignItems: "center" },
});
