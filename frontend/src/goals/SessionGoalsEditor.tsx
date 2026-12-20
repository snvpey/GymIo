import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { GOAL_KEYS, GOAL_RULES, GoalKey, SessionGoals, stepGoal } from "./sessionGoals";

const LABEL_KEYS: Record<GoalKey, string> = {
  sessionsPerWeek: "goals.perWeek",
  sessionsPerMonth: "goals.perMonth",
  sessionsPerYear: "goals.perYear",
};

/**
 * The three session goals (GYM-212), each with - and +. A goal not set reads "Aucun"; - on the
 * smallest value removes it. Used by the onboarding and by Progrès.
 */
export function SessionGoalsEditor({ goals, onChange }: { goals: SessionGoals; onChange: (goals: SessionGoals) => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: tokens.surface }]}>
      {GOAL_KEYS.map((key, index) => {
        const value = goals[key];
        const label = t(LABEL_KEYS[key]);
        const valueText = value === null ? t("goals.none") : t("goals.sessions", { count: value });
        return (
          <View
            key={key}
            testID={`goal-row-${key}`}
            style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.separator }]}>
            <View style={styles.text}>
              <Text style={{ color: tokens.textPrimary, ...typography.body }}>{label}</Text>
              <Text testID={`goal-value-${key}`} style={{ color: value === null ? tokens.textSecondary : tokens.textPrimary, ...typography.headline }}>
                {valueText}
              </Text>
            </View>
            <StepButton
              testID={`goal-minus-${key}`}
              icon="remove"
              disabled={value === null}
              accessibilityLabel={t("goals.decrease", { goal: label })}
              onPress={() => onChange({ ...goals, [key]: stepGoal(key, value, -1) })}
            />
            <StepButton
              testID={`goal-plus-${key}`}
              icon="add"
              disabled={value !== null && value >= GOAL_RULES[key].max}
              accessibilityLabel={t("goals.increase", { goal: label })}
              onPress={() => onChange({ ...goals, [key]: stepGoal(key, value, 1) })}
            />
          </View>
        );
      })}
    </View>
  );
}

function StepButton({
  testID,
  icon,
  disabled,
  accessibilityLabel,
  onPress,
}: {
  testID: string;
  icon: "add" | "remove";
  disabled: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.step,
        { backgroundColor: tokens.surfaceSecondary },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <Ionicons name={icon} size={20} color={tokens.textPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, paddingHorizontal: spacing.lg, width: "100%" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  text: { flex: 1, gap: 2 },
  step: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.7 },
});
