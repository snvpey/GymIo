import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { IconButton } from "@/components/Button";

// Matches the Figma profile mockup's field-row label style (uppercase, tracked, semibold) -
// only used by the Profile tabs (IdentityTab and friends), so this is safe to specialize without a prop.
const LABEL_LETTER_SPACING = 0.6;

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

  if (!isEditing) {
    return (
      <Pressable onPress={onStartEdit} style={styles.row}>
        <View style={styles.readColumn}>
          <Text
            style={{
              color: tokens.textSecondary,
              fontSize: 11,
              fontWeight: "600",
              letterSpacing: LABEL_LETTER_SPACING,
              textTransform: "uppercase",
            }}>
            {label}
          </Text>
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
      <Text style={{ color: tokens.textSecondary, fontSize: typography.caption.fontSize, marginBottom: spacing.xs }}>
        {label}
      </Text>
      {children}
      <View style={styles.confirmRow}>
        <IconButton symbol="✕" onPress={onCancel} tint={tokens.error} />
        <Pressable onPress={onConfirm}>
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
  confirmRow: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.md, marginTop: spacing.sm },
});
