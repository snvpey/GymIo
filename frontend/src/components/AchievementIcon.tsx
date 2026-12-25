import React from "react";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { useTheme } from "@/theme/ThemeProvider";
import { ACHIEVEMENT_CATEGORY_COLORS, AchievementCategory } from "@/services/achievementService";

/**
 * GYM-180: one drawn badge per achievement category, instead of the same generic ribbon for all.
 * A hexagon plate (the "medal"), a glyph that says what is rewarded, and one pip per tier reached
 * (Bronze 1 to Diamant 5), so the tier reads on the badge itself and not only in the text.
 * Drawn on a 24-unit grid with a single stroke weight so the five glyphs look like one family,
 * and stays legible from 20 to 40 px.
 */

const HEXAGON = "M12 2.2 20.4 7v10L12 21.8 3.6 17V7Z";
const STROKE = 1.6;

/** The glyph of each category, kept inside y 6 to 16 so the tier pips fit below. */
function Glyph({ category, color }: { category: AchievementCategory; color: string }) {
  const stroke = { stroke: color, strokeWidth: STROKE, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  switch (category) {
    // Séances complétées: a calendar page with a tick.
    case "WORKOUT_COUNT":
      return (
        <G {...stroke}>
          <Rect x={7.4} y={7.2} width={9.2} height={8.6} rx={1.6} />
          <Path d="M7.4 9.8h9.2M9.6 6.2v2M14.4 6.2v2M10 12.9l1.4 1.4 2.8-2.8" />
        </G>
      );
    // Série de semaines actives: a flame.
    case "STREAK_WEEKS":
      return (
        <G {...stroke}>
          <Path d="M12 6.2c.5 1.9 3.1 3.2 3.1 6.1a3.1 3.1 0 0 1-6.2 0c0-1.3.6-2.2 1.4-2.9.1 1 .6 1.7 1.2 1.9-.3-1.7-.1-3.4.5-5.1Z" />
        </G>
      );
    // Variété d'exercices: four different shapes.
    case "EXERCISE_VARIETY":
      return (
        <G {...stroke}>
          <Circle cx={9.3} cy={9} r={1.8} />
          <Rect x={13} y={7.2} width={3.6} height={3.6} rx={0.6} />
          <Path d="M9.3 12.4l2 3.4H7.3Z" />
          <Path d="M14.8 12.2v3.6M13 14h3.6" />
        </G>
      );
    // Suivi corporel: a tape measure with its tape pulled out.
    case "BODY_TRACKING":
      return (
        <G {...stroke}>
          <Circle cx={10.6} cy={10.6} r={3.6} />
          <Circle cx={10.6} cy={10.6} r={1.1} />
          <Path d="M10.6 14.2h6.4v-2.2M13.4 14.2v-1.1M15.2 14.2v-1.1" />
        </G>
      );
    // GYM-243, Défi de démarrage: a flag on its pole.
    case "STARTER":
      return (
        <G {...stroke}>
          <Path d="M8.4 16V6.6M8.4 7.2h7.4l-1.6 2.3 1.6 2.3H8.4" />
        </G>
      );
    // Volume total soulevé: a loaded barbell.
    case "STRENGTH_VOLUME":
      return (
        <G {...stroke}>
          <Path d="M6.2 11.6h11.6M8.4 8.6v6M10.2 9.6v4M15.6 8.6v6M13.8 9.6v4" />
        </G>
      );
  }
}

export function AchievementIcon({
  category,
  tier,
  unlocked,
  size = 40,
}: {
  category: AchievementCategory;
  /** Tier of this badge, 1 (Bronze) to 5 (Diamant): one pip each. */
  tier: number;
  /** A locked badge is the same drawing, switched off (outline only, muted color). */
  unlocked: boolean;
  size?: number;
}) {
  const { tokens } = useTheme();
  const color = unlocked ? ACHIEVEMENT_CATEGORY_COLORS[category] : tokens.textTertiary;
  const pips = Math.max(1, Math.min(5, tier));
  const pipGap = 1.9;
  const firstPipX = 12 - ((pips - 1) * pipGap) / 2;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID={`achievement-icon-${category}`}>
      <Path
        d={HEXAGON}
        fill={unlocked ? color : "none"}
        fillOpacity={unlocked ? 0.18 : 0}
        stroke={color}
        strokeOpacity={unlocked ? 0.9 : 0.6}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <Glyph category={category} color={color} />
      {Array.from({ length: pips }, (_, index) => (
        <Circle
          key={index}
          cx={firstPipX + index * pipGap}
          cy={18.4}
          r={0.7}
          fill={unlocked ? color : "none"}
          stroke={color}
          strokeWidth={unlocked ? 0 : 0.5}
        />
      ))}
    </Svg>
  );
}
