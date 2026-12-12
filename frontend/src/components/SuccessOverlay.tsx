import React, { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Modal, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { scrim } from "@/theme/fixedColors";

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Centered animated badge, replacing plain confirmation text - originally just "saved
 * successfully" (checkmark), now also reused for "workout démarré" (play icon) so starting a
 * session gets the same clear, brief visual confirmation instead of no feedback at all.
 * Auto-dismisses.
 *
 * Rendered in a transparent Modal so it is centered on the screen, not on its parent (GYM-127):
 * the profile tabs render it inside a long ScrollView, where an absolute fill covered the whole
 * page and put the badge out of view at the bottom. The Modal also blocks taps while it shows,
 * and screen readers get the confirmation as an announcement.
 */
export function SuccessOverlay({
  visible,
  onDone,
  icon = "checkmark",
  color,
  announcement,
}: {
  visible: boolean;
  onDone: () => void;
  icon?: IoniconName;
  color?: string;
  /** What screen readers announce; defaults to "Enregistré". */
  announcement?: string;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    AccessibilityInfo.announceForAccessibility(announcement ?? t("common.saved"));
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
        scale.setValue(0);
        onDone();
      });
    }, 1100);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <Animated.View testID="success-overlay" style={[styles.backdrop, { opacity }]}>
        <Animated.View
          testID="success-overlay-badge"
          style={[styles.badge, { backgroundColor: color ?? tokens.success, transform: [{ scale }] }]}>
          <Ionicons name={icon} size={40} color={tokens.onAccent} />
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: scrim(0.15),
  },
  badge: {
    width: 84,
    height: 84,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
});
