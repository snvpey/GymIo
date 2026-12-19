import React, { useEffect, useRef, useState } from "react";
import { Text, TextStyle } from "react-native";
import { isReducedMotion } from "@/hooks/useReducedMotion";
import { formatDecimal } from "@/utils/format";

const DURATION_MS = 650;

// Ease-out cubic: fast at first, soft landing on the final value.
function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

const defaultFormat = (n: number) => formatDecimal(Math.round(n));

/**
 * Number counter: when the value changes, the text counts from the old value to the new one
 * instead of jumping. Main use: the app now opens on the values cached on the device, and the
 * fresh numbers from the server arrive a moment later; they count up (or down) to it, so the
 * update reads as a change instead of a flicker.
 *
 * Digits are tabular (same width), so the text does not wobble while it counts. The first value
 * shown is drawn as is (no count from 0 on every screen open); a value that arrives after a
 * placeholder ("—" while loading) counts up from 0. Non-numeric values are shown as plain text.
 */
export function CountUpNumber({
  value,
  style,
  format = defaultFormat,
  suffix = "",
  testID,
}: {
  value: number | string | null | undefined;
  style: TextStyle | TextStyle[];
  format?: (n: number) => string;
  suffix?: string;
  testID?: string;
}) {
  const target = typeof value === "number" && Number.isFinite(value) ? value : null;
  const [shown, setShown] = useState<number | null>(target);
  const shownRef = useRef<number | null>(target);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (target === null) {
      shownRef.current = null;
      setShown(null);
      return;
    }
    const from = shownRef.current ?? 0;
    if (from === target || isReducedMotion()) {
      shownRef.current = target;
      setShown(target);
      return;
    }

    const start = Date.now();
    const tick = () => {
      const progress = Math.min(1, (Date.now() - start) / DURATION_MS);
      const next = from + (target - from) * easeOut(progress);
      shownRef.current = progress === 1 ? target : next;
      setShown(shownRef.current);
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      // Interrupted mid-count: the next count starts from where the text is now.
    };
  }, [target]);

  const text = target === null ? String(value ?? "—") : `${format(shown ?? target)}${suffix}`;
  const finalText = target === null ? text : `${format(target)}${suffix}`;

  return (
    <Text style={[{ fontVariant: ["tabular-nums"] }, style]} accessibilityLabel={finalText} testID={testID}>
      {text}
    </Text>
  );
}
