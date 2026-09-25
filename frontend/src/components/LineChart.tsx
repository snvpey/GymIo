import React, { useState } from "react";
import { LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

const HEIGHT = 180;
const PADDING = 16;

export interface ChartPoint {
  value: number;
  /** Shown under the x-axis for the first/last point only (e.g. a date) — omit for no x-axis labels. */
  label?: string;
}

/** Minimal hand-rolled SVG line chart — no zoom/pan/tooltips, a smoothed (Catmull-Rom) trend line. */
export function LineChart({ points, unit }: { points: ChartPoint[]; unit?: string }) {
  const { tokens } = useTheme();
  const [width, setWidth] = useState(0);

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  if (points.length < 2 || width === 0) {
    return (
      <View style={styles.container} onLayout={onLayout}>
        {points.length < 2 && (
          <Text style={{ color: tokens.textSecondary, ...typography.caption, padding: spacing.md }}>—</Text>
        )}
      </View>
    );
  }

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const usableWidth = width - PADDING * 2;
  const usableHeight = HEIGHT - PADDING * 2;

  const coords = points.map((p, index) => {
    const x = PADDING + (index / (points.length - 1)) * usableWidth;
    const y = PADDING + usableHeight - ((p.value - min) / range) * usableHeight;
    return { x, y };
  });

  const firstLabel = points[0].label;
  const lastLabel = points[points.length - 1].label;

  return (
    <View style={styles.container} onLayout={onLayout}>
      <View style={styles.labelRow}>
        <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
          {formatValue(max)}
          {unit ?? ""}
        </Text>
      </View>
      <Svg width={width} height={HEIGHT}>
        {/* Three evenly-spaced gridlines, matching the Figma reference (33:3524) exactly. */}
        {[0.25, 0.5, 0.75].map((fraction) => (
          <Line
            key={fraction}
            x1={PADDING}
            y1={PADDING + usableHeight * fraction}
            x2={width - PADDING}
            y2={PADDING + usableHeight * fraction}
            stroke={tokens.separator}
            strokeWidth={1}
          />
        ))}
        <Path d={toSmoothPath(coords)} fill="none" stroke={tokens.accent} strokeWidth={2} />
        {/* Only the current (last) point gets a marker — one dot, not one per sample — so the
            smooth line reads cleanly instead of being broken up by a circle at every step. */}
        <Circle
          cx={coords[coords.length - 1].x}
          cy={coords[coords.length - 1].y}
          r={4}
          fill={tokens.accent}
          stroke={tokens.surface}
          strokeWidth={2}
        />
      </Svg>
      {(firstLabel || lastLabel) && (
        <View style={styles.xAxisRow}>
          <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{firstLabel ?? ""}</Text>
          <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{lastLabel ?? ""}</Text>
        </View>
      )}
    </View>
  );
}

function formatValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Catmull-Rom-style cubic Bezier smoothing (tension 1/6) — avoids sharp linear segments between points. */
function toSmoothPath(coords: { x: number; y: number }[]): string {
  let path = `M ${coords[0].x},${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i === 0 ? i : i - 1];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[i + 2 < coords.length ? i + 2 : i + 1];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    path += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
  }
  return path;
}

const styles = StyleSheet.create({
  container: { width: "100%" },
  labelRow: { flexDirection: "row", justifyContent: "flex-end" },
  xAxisRow: { flexDirection: "row", justifyContent: "space-between" },
});
