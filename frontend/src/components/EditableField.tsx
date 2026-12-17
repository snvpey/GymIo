import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { useTranslation } from "react-i18next";
import { Button } from "./Button";
import { ProcessStatus, StatusButton } from "./motion/StatusButton";

// Field-row label: semibold, sentence case (GYM-135 dropped the tracked ALL CAPS of the Figma
// mockup). Only used by the Profile tabs (IdentityTab and friends).

/**
 * Shows a field as read-only (label + value + chevron) until the user asks to edit it;
 * editing then shows `children` (the field-specific editor) with "Annuler" and "Enregistrer".
 * Data is always shown in consultation mode first, never straight into an editable input.
 *
 * GYM-193: the save button is the app's one StatusButton (loading, then "Enregistré" with the
 * check), so saving a field looks like every other update in the app. The parent closes the field
 * once `status` has shown "success".
 */
export function EditableField({
  label,
  displayValue,
  isEditing,
  onStartEdit,
  onConfirm,
  onCancel,
  status = "idle",
  children,
}: {
  label: string;
  displayValue: string;
  isEditing: boolean;
  onStartEdit: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  /** State of the save request, shown in the save button. */
  status?: ProcessStatus;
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
      <View style={styles.actionsRow}>
        <View style={styles.action}>
          <Button
            testID="editable-field-cancel"
            label={t("common.cancel")}
            variant="secondary"
            onPress={onCancel}
            disabled={status === "loading" || status === "success"}
          />
        </View>
        <View style={styles.action}>
          <StatusButton
            testID="editable-field-save"
            fullWidth
            status={status}
            onPress={onConfirm}
            label={t("common.save")}
            loadingLabel={t("common.saving")}
            successLabel={t("common.saved")}
            errorLabel={t("common.retry")}
          />
        </View>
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
  actionsRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  action: { flex: 1 },
});
