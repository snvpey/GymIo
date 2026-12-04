import React from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { SkeletonBlock } from "./Skeleton";

/**
 * Skeletons shaped like the real screens (GYM-123), so a slow first load reads as "this content
 * is coming" instead of a blank screen or a lone spinner. Sizes follow the real layouts by eye.
 */

/** Workouts list: a stack of workout cards (title, muscle tags, meta line, two buttons). */
export function WorkoutListSkeleton({ count = 3 }: { count?: number }) {
  const { tokens } = useTheme();
  return (
    <View style={styles.list}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.card, { backgroundColor: tokens.surface }]}>
          <SkeletonBlock style={styles.title} />
          <View style={styles.row}>
            <SkeletonBlock style={styles.tag} />
            <SkeletonBlock style={styles.tag} />
          </View>
          <SkeletonBlock style={styles.lineNarrow} />
          <View style={styles.row}>
            <SkeletonBlock style={styles.button} />
            <SkeletonBlock style={styles.button} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A detail screen: big title, a paragraph, then a few content blocks. */
export function DetailSkeleton() {
  const { tokens } = useTheme();
  return (
    <View style={styles.detail}>
      <SkeletonBlock style={styles.bigTitle} />
      <SkeletonBlock style={styles.lineWide} />
      <SkeletonBlock style={styles.lineMedium} />
      <View style={[styles.card, styles.tallCard, { backgroundColor: tokens.surface }]} />
      <View style={[styles.card, { backgroundColor: tokens.surface }]}>
        <SkeletonBlock style={styles.lineWide} />
        <SkeletonBlock style={styles.lineMedium} />
        <SkeletonBlock style={styles.lineNarrow} />
      </View>
    </View>
  );
}

/** A ranked list in one card (The Vault, records): rank, name + date, value. */
export function RankedListSkeleton({ count = 6 }: { count?: number }) {
  const { tokens } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: tokens.surface }]}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.rankRow}>
          <SkeletonBlock style={styles.rank} />
          <View style={styles.rankText}>
            <SkeletonBlock style={styles.lineMedium} />
            <SkeletonBlock style={styles.lineShort} />
          </View>
          <SkeletonBlock style={styles.value} />
        </View>
      ))}
    </View>
  );
}

/** Profile: dark hero (avatar, name, level), stats bar, then the tab pill and two cards. */
export function ProfileSkeleton({ heroColor, heroBlockColor }: { heroColor: string; heroBlockColor: string }) {
  const { tokens } = useTheme();
  const onHero = { backgroundColor: heroBlockColor };
  return (
    <View>
      <View style={[styles.hero, { backgroundColor: heroColor }]}>
        <SkeletonBlock style={[styles.avatar, onHero]} />
        <SkeletonBlock style={[styles.heroName, onHero]} />
        <SkeletonBlock style={[styles.heroBadge, onHero]} />
        <View style={styles.statsRow}>
          <SkeletonBlock style={[styles.stat, onHero]} />
          <SkeletonBlock style={[styles.stat, onHero]} />
          <SkeletonBlock style={[styles.stat, onHero]} />
        </View>
      </View>
      <View style={styles.detail}>
        <SkeletonBlock style={styles.pill} />
        <View style={[styles.card, { backgroundColor: tokens.surface }]}>
          <SkeletonBlock style={styles.lineWide} />
          <SkeletonBlock style={styles.lineMedium} />
        </View>
        <View style={[styles.card, { backgroundColor: tokens.surface }]}>
          <SkeletonBlock style={styles.lineWide} />
          <SkeletonBlock style={styles.lineMedium} />
          <SkeletonBlock style={styles.lineNarrow} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  tallCard: { height: 180 },
  row: { flexDirection: "row", gap: spacing.sm },
  title: { height: 18, width: "60%" },
  tag: { height: 24, width: 84, borderRadius: radius.pill },
  button: { height: 40, flex: 1, borderRadius: radius.md },
  detail: { padding: spacing.lg, gap: spacing.md },
  bigTitle: { height: 28, width: "70%" },
  lineWide: { height: 14, width: "90%" },
  lineMedium: { height: 14, width: "65%" },
  lineNarrow: { height: 12, width: "40%" },
  lineShort: { height: 10, width: "30%" },
  rankRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rank: { width: 24, height: 14 },
  rankText: { flex: 1, gap: spacing.xs },
  value: { width: 56, height: 16 },
  hero: { alignItems: "center", paddingTop: spacing.xxl, paddingBottom: spacing.lg, gap: spacing.sm },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  heroName: { width: 160, height: 22 },
  heroBadge: { width: 90, height: 24, borderRadius: radius.pill },
  statsRow: { flexDirection: "row", gap: spacing.xl, marginTop: spacing.md },
  stat: { width: 64, height: 36 },
  pill: { height: 44, borderRadius: radius.md },
});
