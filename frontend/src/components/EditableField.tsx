import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { useTranslation } from "react-i18next";

// Field-row label: semibold, sentence case (GYM-135 dropped the tracked ALL CAPS of the Figma
// mockup). Only used by the Profile tabs (IdentityTab and friends).

/**
 * Shows a field as read-only (label + value + pencil) until the user asks to edit it;
 * editing then shows `children` (the field-specific editor) with a confirm/cancel pair.
 * Data is always shown in consultation mode first — never straight into an editable input.
 */
export function EditableField({
  label,
  displayValue,
  isEditing,
  onStartEdit,
  onConfirm,
  onCancel,
  children,
}: {
  label: string;
  displayValue: string;
  isEditing: boolean;
  onStartEdit: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  const { tokens } = useTheme();
  const { t } = useTranslation();

  if (!isEditing) {
    return (
      <Pressable onPress={onStartEdit} style={styles.row}>
        <View style={styles.readColumn}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>{label}</Text>
          <Text style={{ color: tokens.textPrimary, fontSize: typography.body.fontSize, marginTop: spacing.xs }}>
            {displayValue}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
      </Pressable>
    );
  }

  return (
    <View style={styles.editingBlock}>
      <Text style={[styles.label, { color: tokens.textSecondary, marginBottom: spacing.sm }]}>{label}</Text>
      {children}
      <View style={styles.confirmRow}>
        <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel={t("common.cancel")} style={styles.actionTarget}>
          <Text style={{ color: tokens.error, fontSize: 17, fontWeight: "600" }}>✕</Text>
        </Pressable>
        <Pressable onPress={onConfirm} accessibilityRole="button" accessibilityLabel={t("common.validate")} style={styles.actionTarget}>
          <Ionicons name="checkmark-circle" size={28} color={tokens.success} />
        </Pressable>
      </View>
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
  // Same label style in read and edit mode, so a row doesn't change look when it opens (GYM-144).
  label: { fontSize: 13, fontWeight: "600" },
  confirmRow: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: spacing.xs, marginTop: spacing.xs },
  // 44x44 minimum touch target around the small cancel/confirm glyphs (GYM-144).
  actionTarget: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
});
