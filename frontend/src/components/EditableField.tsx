import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { ProcessStatus } from "./motion/StatusButton";
import { SaveIndicator } from "./motion/SaveIndicator";

// Field-row label: semibold, sentence case (GYM-135 dropped the tracked ALL CAPS of the Figma
// mockup). Only used by the Profile tabs (IdentityTab and friends).

/**
 * Shows a field as read-only (label + value + chevron) until the user taps it; the row then shows
 * `children`, the field's editor. Data is always shown in consultation mode first, never straight
 * into an editable input.
 *
 * GYM-195: there is no Annuler / Enregistrer any more. The parent saves the change by itself
 * (a choice right away, a text after a short pause or when the keyboard closes) and passes the
 * state of that save, shown next to the label in both modes.
 */
export function EditableField({
  label,
  displayValue,
  isEditing,
  onStartEdit,
  status = "idle",
  onRetry,
  testID,
  children,
}: {
  label: string;
  displayValue: string;
  isEditing: boolean;
  onStartEdit: () => void;
  /** State of the last save of this field. */
  status?: ProcessStatus;
  onRetry?: () => void;
  testID?: string;
  children?: React.ReactNode;
}) {
  const { tokens } = useTheme();

  const labelRow = (
    <View style={styles.labelRow}>
      <Text style={[styles.label, { color: tokens.textSecondary }]}>{label}</Text>
      <SaveIndicator status={status} onRetry={onRetry} background={tokens.surface} />
    </View>
  );

  if (!isEditing) {
    return (
      <Pressable testID={testID} onPress={onStartEdit} accessibilityRole="button" style={styles.row}>
        <View style={styles.readColumn}>
          {labelRow}
          <Text style={{ color: tokens.textPrimary, fontSize: typography.body.fontSize, marginTop: spacing.xs }}>
            {displayValue}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
      </Pressable>
    );
  }

  return (
    <View testID={testID ? `${testID}-editing` : undefined} style={styles.editingBlock}>
      <View style={{ marginBottom: spacing.sm }}>{labelRow}</View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  readColumn: { flex: 1 },
  editingBlock: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  // Same label style in read and edit mode, so a row doesn't change look when it opens (GYM-144).
  label: { fontSize: 13, fontWeight: "600", flexShrink: 1 },
});
