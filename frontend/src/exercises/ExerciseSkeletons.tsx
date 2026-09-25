import React from "react";
import { StyleSheet, View } from "react-native";
import { radius, spacing } from "@/theme/tokens";
import { SkeletonBlock } from "@/components/Skeleton";

/** Mirrors ExoCard's shape (a horizontal bar: square photo thumb + name) so the exercise list's
 * loading state reads as "rows are about to appear" rather than a spinner in blank space (item
 * 4). Sizes are kept in sync with ExercisesScreen's exoList/exoRow styles by eye - both describe
 * the same visual row. */
export function ExerciseCardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.cardWrap}>
          <SkeletonBlock style={styles.photo} />
          <SkeletonBlock style={styles.lineWide} />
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
  grid: { gap: spacing.sm, marginTop: spacing.sm },
  cardWrap: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, padding: spacing.sm },
  photo: { width: 56, height: 56, borderRadius: radius.md },
  lineWide: { height: 14, flex: 1 },
  rowList: { width: "100%" },
  row: { borderRadius: radius.md, padding: 11, marginBottom: spacing.sm },
  rowText: { gap: 6 },
  rowLineWide: { height: 14, width: "70%" },
  rowLineNarrow: { height: 11, width: "40%" },
});
