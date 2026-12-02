import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

// One app-wide copy of the system "reduce motion" setting (iOS Réduire les animations, Android
// "Supprimer les animations", prefers-reduced-motion on the web). Kept at module level so a
// component mounting later reads the known value right away instead of animating once first.
let reducedMotion = false;
const listeners = new Set<() => void>();

function setReducedMotion(value: boolean) {
  if (value === reducedMotion) return;
  reducedMotion = value;
  listeners.forEach((listener) => listener());
}

AccessibilityInfo.isReduceMotionEnabled?.()
  .then(setReducedMotion)
  .catch(() => {});
AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReducedMotion);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Current value of the setting, outside React (animation helpers). */
export function isReducedMotion(): boolean {
  return reducedMotion;
}

/** True when the user asked the system for fewer animations (GYM-123). */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, isReducedMotion, isReducedMotion);
}
