import React from "react";
import { StyleSheet, View } from "react-native";
import { radius, spacing } from "@/theme/tokens";
import { SkeletonBlock } from "@/components/Skeleton";

/** Mirrors ExoCard's shape (photo + 2 text lines, same grid layout) so the exercise grid's
 * loading state reads as "cards are about to appear" rather than a spinner in blank space
 * (item 4). Sizes are kept in sync with ExercisesScreen's exoGrid/exoCard styles by eye - both
 * describe the same visual card. */
export function ExerciseCardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.cardWrap}>
          <SkeletonBlock style={styles.photo} />
          <View style={styles.info}>
            <SkeletonBlock style={styles.lineWide} />
            <SkeletonBlock style={styles.lineNarrow} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Mirrors the name-search modal's result rows. */
export function ExerciseRowSkeletonList({ count = 4 }: { count?: number }) {
  return (
    <View style={styles.rowList}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.row}>
          <View style={styles.rowText}>
            <SkeletonBlock style={styles.rowLineWide} />
            <SkeletonBlock style={styles.rowLineNarrow} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.sm },
  cardWrap: { width: "47%", borderRadius: radius.lg, overflow: "hidden" },
  photo: { width: "100%", aspectRatio: 167 / 110, borderRadius: 0 },
  info: { padding: 10, gap: 6, width: "100%" },
  lineWide: { height: 13, width: "80%" },
  lineNarrow: { height: 11, width: "50%" },
  rowList: { width: "100%" },
  row: { borderRadius: radius.md, padding: 11, marginBottom: spacing.sm },
  rowText: { gap: 6 },
  rowLineWide: { height: 14, width: "70%" },
  rowLineNarrow: { height: 11, width: "40%" },
});
