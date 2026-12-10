import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { AvailabilityStatus } from "@/hooks/useAvailabilityCheck";
import { TearButton } from "@/components/motion/TearButton";
import { useTranslation } from "react-i18next";

/**
 * Shared building blocks for the Login/Register screens (Figma "login page" canvas, node 73:22 -
 * "Connexion Gymio" + the 5 "Inscription · ..." frames). Kept local to src/auth rather than in
 * src/components since the exact chrome here (pill buttons with a drop shadow, the specific
 * bordered-field style, the step footer) is specific to this onboarding flow and not reused
 * elsewhere in the app.
 */

// GYM-143: field borders and upcoming progress segments must reach 3:1 against the background
// (WCAG 1.4.11). iOS systemGray sits at ~3.3:1 on white and ~6:1 on black, so one value works in
// both themes.
const CONTRAST_GRAY = "#8E8E93";

const PILL_SHADOW = {
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 12 },
  shadowOpacity: 0.4,
  shadowRadius: 28,
  elevation: 8,
} as const;

export function AuthMonogram({ size = 52 }: { size?: number }) {
  const { tokens } = useTheme();
  return (
    <View
      style={[
        styles.monogram,
        { width: size, height: size, borderRadius: size * (16 / 52), backgroundColor: tokens.accent },
        PILL_SHADOW,
      ]}>
      <Text style={{ color: tokens.onAccent, fontSize: size * (25 / 52), fontWeight: "800" }}>G</Text>
    </View>
  );
}

/** Big title + description, shared by every screen in this flow (the "GYMIO" eyebrow above the
 * title was dropped: the title carries the screen on its own). */
export function AuthIntro({ title, description }: { title: string; description: string }) {
  const { tokens } = useTheme();
  return (
    <View style={{ gap: spacing.sm, width: "100%" }}>
      <Text style={{ color: tokens.textPrimary, ...typography.largeTitle, fontSize: 28, lineHeight: 34 }}>{title}</Text>
      <Text style={{ color: tokens.textSecondary, ...typography.callout, lineHeight: 21 }}>{description}</Text>
    </View>
  );
}

/** A labeled bordered input row: optional left icon, the field itself (children), optional right accessory. */
export function AuthField({
  label,
  icon,
  rightAccessory,
  children,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  rightAccessory?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { tokens } = useTheme();
  return (
    <View style={{ gap: spacing.sm, width: "100%" }}>
      <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{label}</Text>
      <View style={[styles.fieldBox, { backgroundColor: tokens.surface, borderColor: CONTRAST_GRAY }]}>
        {icon && <Ionicons name={icon} size={19} color={tokens.textSecondary} />}
        {children}
        {rightAccessory}
      </View>
    </View>
  );
}

/** Pre-styled TextInput meant to sit inside <AuthField> - flex:1 so it fills the row. */
/** Small right-accessory icon for an <AuthField> reflecting a debounced availability check
 * (item 1) - a spinner while checking, a green check once free, a red cross once taken. Idle/
 * error states render nothing so the field looks untouched. */
export function AvailabilityIndicator({ status }: { status: AvailabilityStatus }) {
  const { tokens } = useTheme();
  if (status === "checking") return <ActivityIndicator size="small" color={tokens.textSecondary} />;
  if (status === "available") return <Ionicons name="checkmark-circle" size={20} color="#23845b" />;
  if (status === "taken") return <Ionicons name="close-circle" size={20} color={tokens.error} />;
  return null;
}

export function AuthTextInput(props: React.ComponentProps<typeof TextInput>) {
  const { tokens } = useTheme();
  return (
    <TextInput
      placeholderTextColor={tokens.textSecondary}
      {...props}
      style={[styles.fieldInput, { color: tokens.textPrimary }, props.style]}
    />
  );
}

/** A selectable full-width card row (Figma "Choix") - used for Sexe and for the experience level. */
export function AuthChoiceRow({
  icon,
  label,
  description,
  selected,
  onPress,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.choiceRow,
        { backgroundColor: selected ? tokens.accent : tokens.surface, borderColor: selected ? tokens.accent : CONTRAST_GRAY },
        pressed && { opacity: 0.85 },
      ]}>
      {icon && <Ionicons name={icon} size={20} color={selected ? tokens.onAccent : tokens.textSecondary} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: selected ? tokens.onAccent : tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{label}</Text>
        {description && (
          <Text style={{ color: selected ? tokens.onAccent : tokens.textSecondary, fontSize: 12 }}>{description}</Text>
        )}
      </View>
      <View style={[styles.radioOuter, { borderColor: selected ? tokens.onAccent : tokens.textSecondary }]}>
        {selected && <View style={[styles.radioInner, { backgroundColor: tokens.onAccent }]} />}
      </View>
    </Pressable>
  );
}

/** Top row shared by every Register step: monogram on step 1, a circular back button afterwards. */
export function RegisterStepHeader({
  showBack,
  onBack,
  stepLabel,
}: {
  showBack: boolean;
  onBack: () => void;
  stepLabel: string;
}) {
  const { tokens } = useTheme();
  return (
    <View style={styles.topRow}>
      {showBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={8}
          style={[styles.backCircle, { backgroundColor: tokens.surface, borderColor: tokens.surfaceSecondary }]}>
          <Ionicons name="arrow-back" size={18} color={tokens.textPrimary} />
        </Pressable>
      ) : (
        <AuthMonogram size={44} />
      )}
      {/* GYM-143: the footer's segment bar is the one progress indicator; the step stays readable
          to screen readers here. */}
      <View accessible accessibilityLabel={stepLabel} />
    </View>
  );
}

/**
 * Primary CTA + segmented progress bar, shared by every Register step. GYM-143: the bar is the
 * only progress indicator (no "1 / 7" counter, no label in the header), and upcoming segments are
 * a mid gray that reaches 3:1 on both themes. With `tear`, the CTA is the tear-off ticket (last
 * step: the sign-up itself).
 */
export function RegisterStepFooter({
  step,
  totalSteps,
  primaryLabel,
  onPrimaryPress,
  primaryDisabled,
  primaryLoading,
  secondaryLabel,
  onSecondaryPress,
  tear,
  hidePrimary,
}: {
  step: number;
  totalSteps: number;
  primaryLabel: string;
  onPrimaryPress: () => void;
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  secondaryLabel?: string;
  onSecondaryPress?: () => void;
  tear?: { description: string; confirmedLabel: string; resetSignal: number };
  /** The step draws its own actions (sign-up's Apple/Google step): only the progress bar stays. */
  hidePrimary?: boolean;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  return (
    <View style={{ gap: spacing.md, width: "100%" }}>
      {hidePrimary ? null : tear ? (
        <TearButton
          icon="person-add-outline"
          label={primaryLabel}
          description={tear.description}
          stubLabel={t("auth.tearStub")}
          confirmedLabel={tear.confirmedLabel}
          onConfirm={onPrimaryPress}
          disabled={primaryDisabled && !primaryLoading}
          loading={primaryLoading}
          resetSignal={tear.resetSignal}
        />
      ) : (
        <Button
          label={primaryLabel}
          onPress={onPrimaryPress}
          disabled={primaryDisabled}
          loading={primaryLoading}
          style={{ borderRadius: radius.pill, ...PILL_SHADOW }}
        />
      )}
      {secondaryLabel && onSecondaryPress && (
        <Pressable onPress={onSecondaryPress}>
          <Text style={{ color: tokens.accent, textAlign: "center", fontSize: typography.callout.fontSize }}>{secondaryLabel}</Text>
        </Pressable>
      )}
      <View
        style={{ flexDirection: "row", gap: 6, width: "100%" }}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t("auth.stepCounter", { current: step + 1, total: totalSteps })}>
        {Array.from({ length: totalSteps }).map((_, i) => (
          <View key={i} style={[styles.segment, { backgroundColor: i <= step ? tokens.textPrimary : CONTRAST_GRAY }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  monogram: { alignItems: "center", justifyContent: "center" },
  fieldBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 52,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
  },
  fieldInput: { flex: 1, fontSize: 15, fontWeight: "500", padding: 0 },
  choiceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 56,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 14,
    width: "100%",
  },
  radioOuter: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: "100%" },
  backCircle: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  segment: { flex: 1, height: 4, borderRadius: radius.pill },
});
