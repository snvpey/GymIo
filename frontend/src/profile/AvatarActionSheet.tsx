import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { useDeviceInsets } from "@/components/TopBanners";

export type AvatarAction = "library" | "camera" | "remove";

/** Bottom sheet opened by a tap on the profile photo: library, camera, remove (GYM-125). */
export function AvatarActionSheet({
  visible,
  hasAvatar,
  onSelect,
  onClose,
}: {
  visible: boolean;
  hasAvatar: boolean;
  onSelect: (action: AvatarAction) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useDeviceInsets();

  const options: { action: AvatarAction; label: string; icon: keyof typeof Ionicons.glyphMap; destructive?: boolean }[] = [
    { action: "library", label: t("profile.avatarFromLibrary"), icon: "images-outline" },
    { action: "camera", label: t("profile.avatarFromCamera"), icon: "camera-outline" },
    ...(hasAvatar ? [{ action: "remove" as const, label: t("profile.avatarRemove"), icon: "trash-outline" as const, destructive: true }] : []),
  ];

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t("common.cancel")}>
        <Pressable
          testID="avatar-action-sheet"
          style={[styles.sheet, { backgroundColor: tokens.surface, paddingBottom: insets.bottom + spacing.lg }]}
          onPress={() => {}}>
          <Text style={[styles.title, { color: tokens.textSecondary }]}>{t("profile.avatarSheetTitle")}</Text>
          {options.map((option) => {
            const color = option.destructive ? tokens.error : tokens.textPrimary;
            return (
              <Pressable
                key={option.action}
                accessibilityRole="button"
                onPress={() => onSelect(option.action)}
                style={({ pressed }) => [styles.option, { borderTopColor: tokens.separator }, pressed && styles.pressed]}>
                <Ionicons name={option.icon} size={22} color={color} />
                <Text style={[styles.optionLabel, { color }]}>{option.label}</Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [styles.cancel, { backgroundColor: tokens.surfaceSecondary }, pressed && styles.pressed]}>
            <Text style={[styles.optionLabel, { color: tokens.textPrimary, fontWeight: "600" }]}>{t("common.cancel")}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  title: { fontSize: 13, fontWeight: "600", textAlign: "center", marginBottom: spacing.sm },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 52,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  optionLabel: { fontSize: 17 },
  cancel: { alignItems: "center", justifyContent: "center", minHeight: 52, borderRadius: radius.md, marginTop: spacing.sm },
  pressed: { opacity: 0.6 },
});
