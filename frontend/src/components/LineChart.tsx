import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { formatDate, formatDecimal } from "@/utils/format";
import { SHADOW_COLOR, scrim } from "@/theme/fixedColors";

// GYM-141: svg <text> has no inherited font, so the browser fell back to Times New Roman for the
// axis ticks. Give every label the app's system stack explicitly.
const CHART_FONT = Platform.select({
  ios: "System",
  android: "sans-serif",
  default: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
});

const HEIGHT = 180;
const PADDING = 16;
const AXIS_LABEL_GUTTER = 34; // reserved left-hand width for the y-axis value labels
const BOTTOM_AXIS_HEIGHT = 18; // reserved height under the plot for month labels

export interface ChartPoint {
  value: number;
  /** Real timestamp of this log - drives the time-accurate x position and the tap tooltip's date. */
  date: Date;
}

// Nice, human-friendly step sizes for the y-axis ("tous les 10 kilos, 25 kilos, 100 kilos etc.") -
// tried in order per decade so gridlines land on round values instead of the raw min/max span.
const NICE_STEP_FRACTIONS = [1, 2, 2.5, 5, 10];
const TARGET_TICKS = 4;

/** Short month name in the active language ("févr.", "Feb"), GYM-182. */
function shortMonth(monthIndex: number): string {
  return formatDate(new Date(2000, monthIndex, 1), { month: "short" });
}

// react-native-svg (like web SVG's default `pointer-events: visiblePainted`) doesn't dispatch
// onPress to a shape filled with the literal "transparent" - same gotcha documented in
// BodyMap.tsx. A near-zero alpha fill keeps each point's tap target invisible but still tappable.
const HIT_FILL = scrim(0.01);

function niceStep(range: number, targetTicks: number): number {
  if (range <= 0) return 1;
  const rawStep = range / targetTicks;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const residual = rawStep / magnitude;
  const fraction = NICE_STEP_FRACTIONS.find((f) => f >= residual) ?? 10;
  return fraction * magnitude;
}

function formatValue(value: number): string {
  return formatDecimal(value);
}

function formatBubbleDate(date: Date, includeYear: boolean): string {
  return formatDate(date, includeYear ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" });
}

/** Catmull-Rom-style cubic Bezier smoothing (tension 1/6) - avoids sharp linear segments between points. */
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

/**
 * Minimal hand-rolled SVG line chart - smoothed (Catmull-Rom) trend line, a regularly-stepped
 * value axis (evenly-spaced round numbers, not just the raw min/max), a time-accurate x-axis with
 * a label at every month start it actually spans, and a small marker at every logged point that
 * reveals a date/value speech-bubble tooltip on tap.
 */
export function LineChart({ points, unit }: { points: ChartPoint[]; unit?: string }) {
  const { tokens } = useTheme();
  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  // Defensive: render in chronological order regardless of the order the caller fetched it in,
  // since the x-axis below is now a real time scale, not just "one slot per array index".
  const sorted = useMemo(() => [...points].sort((a, b) => a.date.getTime() - b.date.getTime()), [points]);

  if (sorted.length < 2 || width === 0) {
    return (
      <View style={styles.container} onLayout={onLayout}>
        {sorted.length < 2 && (
          <Text style={{ color: tokens.textSecondary, ...typography.caption, padding: spacing.md }}>—</Text>
        )}
      </View>
    );
  }

  const values = sorted.map((p) => p.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const step = niceStep(rawMax - rawMin, TARGET_TICKS);
  const axisMin = Math.floor(rawMin / step) * step;
  const axisMax = Math.max(axisMin + step, Math.ceil(rawMax / step) * step);
  const valueRange = axisMax - axisMin || 1;
  const ticks: number[] = [];
  for (let v = axisMin; v <= axisMax + step / 2; v += step) {
    ticks.push(Math.round(v * 100) / 100);
  }

  const plotLeft = PADDING + AXIS_LABEL_GUTTER;
  const plotRight = width - PADDING;
  const usableWidth = Math.max(plotRight - plotLeft, 1);
  const usableHeight = HEIGHT - PADDING * 2 - BOTTOM_AXIS_HEIGHT;

  const firstTime = sorted[0].date.getTime();
  const lastTime = sorted[sorted.length - 1].date.getTime();
  const timeRange = lastTime - firstTime;

  const xForTime = (time: number) => plotLeft + (timeRange > 0 ? (time - firstTime) / timeRange : 0) * usableWidth;
  const yForValue = (value: number) => PADDING + usableHeight - ((value - axisMin) / valueRange) * usableHeight;

  const coords = sorted.map((p, index) => ({
    // Every log shared (near enough) the same timestamp would otherwise stack on top of each
    // other on a pure time scale - fall back to even index spacing only in that degenerate case.
    x: timeRange > 0 ? xForTime(p.date.getTime()) : plotLeft + (index / (sorted.length - 1)) * usableWidth,
    y: yForValue(p.value),
  }));

  // Month-start markers ("chaque début de mois") - only the boundaries that actually fall inside
  // the plotted range. Falls back to plain first/last date labels when the whole chart spans less
  // than a month, so a short range never ends up with a blank x-axis.
  const monthTicks: { x: number; label: string }[] = [];
  if (timeRange > 0) {
    const cursor = new Date(sorted[0].date.getFullYear(), sorted[0].date.getMonth(), 1);
    if (cursor.getTime() < firstTime) cursor.setMonth(cursor.getMonth() + 1);
    while (cursor.getTime() <= lastTime) {
      monthTicks.push({ x: xForTime(cursor.getTime()), label: shortMonth(cursor.getMonth()) });
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }
  const spansMultipleYears = sorted[0].date.getFullYear() !== sorted[sorted.length - 1].date.getFullYear();

  const active = activeIndex != null ? sorted[activeIndex] : null;
  const activeCoord = activeIndex != null ? coords[activeIndex] : null;

  return (
    <View style={styles.container} onLayout={onLayout}>
      <Svg width={width} height={HEIGHT}>
        {ticks.map((tick) => {
          const y = yForValue(tick);
          return (
            <React.Fragment key={tick}>
              <Line x1={plotLeft} y1={y} x2={plotRight} y2={y} stroke={tokens.separator} strokeWidth={1} />
              <SvgText x={plotLeft - 6} y={y + 4} fontSize={12} fontFamily={CHART_FONT} fill={tokens.textTertiary} textAnchor="end">
                {formatValue(tick)}
              </SvgText>
            </React.Fragment>
          );
        })}
        {monthTicks.length > 0 &&
          monthTicks.map((tick, index) => (
            <React.Fragment key={index}>
              <Line
                x1={tick.x}
                y1={PADDING}
                x2={tick.x}
                y2={PADDING + usableHeight}
                stroke={tokens.separator}
                strokeWidth={1}
                strokeDasharray="2,3"
              />
              <SvgText x={tick.x} y={HEIGHT - 4} fontSize={12} fontFamily={CHART_FONT} fill={tokens.textTertiary} textAnchor="middle">
                {tick.label}
              </SvgText>
            </React.Fragment>
          ))}
        {monthTicks.length === 0 && (
          <>
            <SvgText x={coords[0].x} y={HEIGHT - 4} fontSize={12} fontFamily={CHART_FONT} fill={tokens.textTertiary} textAnchor="start">
              {formatBubbleDate(sorted[0].date, spansMultipleYears)}
            </SvgText>
            <SvgText x={coords[coords.length - 1].x} y={HEIGHT - 4} fontSize={12} fontFamily={CHART_FONT} fill={tokens.textTertiary} textAnchor="end">
              {formatBubbleDate(sorted[sorted.length - 1].date, spansMultipleYears)}
            </SvgText>
          </>
        )}
        <Path d={toSmoothPath(coords)} fill="none" stroke={tokens.accent} strokeWidth={2} />
        {/* A subtly-visible marker per logged point ("un point que on voit legerement sur la
            courbe pour chaque log") plus its own larger, invisible tap target underneath. */}
        {coords.map((coord, index) => {
          const isActive = index === activeIndex;
          return (
            <React.Fragment key={index}>
              <Circle
                cx={coord.x}
                cy={coord.y}
                r={isActive ? 4.5 : 2.5}
                fill={isActive ? tokens.accent : tokens.textTertiary}
                stroke={tokens.surface}
                strokeWidth={isActive ? 2 : 1}
              />
              <Circle
                cx={coord.x}
                cy={coord.y}
                r={9}
                fill={HIT_FILL}
                onPress={() => setActiveIndex((current) => (current === index ? null : index))}
              />
            </React.Fragment>
          );
        })}
      </Svg>
      {active && activeCoord && (
        <SpeechBubble
          date={active.date}
          value={active.value}
          unit={unit}
          x={activeCoord.x}
          y={activeCoord.y}
          containerWidth={width}
          includeYear={spansMultipleYears}
        />
      )}
    </View>
  );
}

const BUBBLE_WIDTH = 108;
const BUBBLE_HEIGHT = 44;
const BUBBLE_TAIL_SIZE = 6;
const BUBBLE_GAP = 4; // clearance between the point marker and the bubble/tail

/** Comic-book-style speech bubble anchored to a tapped point - flips below the point instead of
 * above when there isn't enough room above it (near the top of the chart). */
function SpeechBubble({
  date,
  value,
  unit,
  x,
  y,
  containerWidth,
  includeYear,
}: {
  date: Date;
  value: number;
  unit?: string;
  x: number;
  y: number;
  containerWidth: number;
  includeYear: boolean;
}) {
  const { tokens } = useTheme();
  const totalHeight = BUBBLE_HEIGHT + BUBBLE_TAIL_SIZE + BUBBLE_GAP;
  const showBelow = y - totalHeight < 0;

  const left = Math.min(Math.max(x - BUBBLE_WIDTH / 2, 4), containerWidth - BUBBLE_WIDTH - 4);
  const tailLeft = Math.min(Math.max(x - left - BUBBLE_TAIL_SIZE, 6), BUBBLE_WIDTH - BUBBLE_TAIL_SIZE * 2 - 6);

  const top = showBelow ? y + BUBBLE_GAP + BUBBLE_TAIL_SIZE : y - totalHeight;

  return (
    <View style={[styles.bubbleWrapper, { left, top }]} pointerEvents="none">
      {showBelow && (
        <View
          style={[
            styles.bubbleTailUp,
            { left: tailLeft, borderBottomColor: tokens.surface },
          ]}
        />
      )}
      <View style={[styles.bubbleCard, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
        <Text style={{ color: tokens.textPrimary, ...typography.caption, fontWeight: "600" }}>
          {formatBubbleDate(date, includeYear)}
        </Text>
        <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
          {formatValue(value)}
          {unit ?? ""}
        </Text>
      </View>
      {!showBelow && (
        <View
          style={[
            styles.bubbleTailDown,
            { left: tailLeft, borderTopColor: tokens.surface },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%" },
  bubbleWrapper: { position: "absolute", width: BUBBLE_WIDTH, alignItems: "flex-start" },
  bubbleCard: {
    width: BUBBLE_WIDTH,
    height: BUBBLE_HEIGHT,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    justifyContent: "center",
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  bubbleTailDown: {
    width: 0,
    height: 0,
    borderLeftWidth: BUBBLE_TAIL_SIZE,
    borderRightWidth: BUBBLE_TAIL_SIZE,
    borderTopWidth: BUBBLE_TAIL_SIZE + 2,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  bubbleTailUp: {
    width: 0,
    height: 0,
    borderLeftWidth: BUBBLE_TAIL_SIZE,
    borderRightWidth: BUBBLE_TAIL_SIZE,
    borderBottomWidth: BUBBLE_TAIL_SIZE + 2,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
});
