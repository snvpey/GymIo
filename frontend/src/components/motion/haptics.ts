import * as Haptics from "expo-haptics";

/**
 * GYM-229: light tap of the main buttons. Never throws: a device without a haptic engine (or a
 * test that mocks expo-haptics partly) simply gets no tap.
 */
export function lightImpact(): void {
  try {
    const result = Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle?.Light);
    result?.catch?.(() => undefined);
  } catch {
    // No haptics available.
  }
}

/** GYM-229: success tap of a celebration (weekly goal reached). */
export function successNotification(): void {
  try {
    const result = Haptics.notificationAsync?.(Haptics.NotificationFeedbackType?.Success);
    result?.catch?.(() => undefined);
  } catch {
    // No haptics available.
  }
}
