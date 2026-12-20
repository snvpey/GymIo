import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { scrim } from "@/theme/fixedColors";
import { BIO_MAX_LENGTH, BIO_MAX_LINES, UserProfile, userService } from "@/services/userService";

/** At most BIO_MAX_LINES lines: extra line breaks typed are dropped. */
export function limitBioLines(text: string): string {
  const lines = text.split("\n");
  return lines.length <= BIO_MAX_LINES ? text : lines.slice(0, BIO_MAX_LINES).join("\n");
}

/** GYM-218: writes or edits the profile's bio, empty removes it. */
export function BioEditorSheet({ visible, bio, onClose }: { visible: boolean; bio: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const [text, setText] = useState(bio ?? "");

  useEffect(() => {
    if (visible) setText(bio ?? "");
  }, [bio, visible]);

  const saveMutation = useMutation({
    mutationFn: () => userService.updateBio(text),
    onSuccess: (profile: UserProfile) => {
      queryClient.setQueryData(["profile"], profile);
      onClose();
    },
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("common.cancel")} />
        <View testID="bio-editor" style={[styles.sheet, { backgroundColor: tokens.surface }]}>
          <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t("myProfile.bioTitle")}</Text>
          <TextInput
            testID="bio-editor-input"
            value={text}
            onChangeText={(value) => setText(limitBioLines(value))}
            placeholder={t("myProfile.bioPlaceholder")}
            placeholderTextColor={tokens.textTertiary}
            maxLength={BIO_MAX_LENGTH}
            multiline
            autoFocus
            style={[styles.input, { color: tokens.textPrimary, backgroundColor: tokens.surfaceSecondary }]}
          />
          <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
            {t("myProfile.bioHint", { count: text.length, max: BIO_MAX_LENGTH })}
          </Text>
          {saveMutation.isError && <Text style={{ color: tokens.error, ...typography.callout }}>{t("myProfile.bioError")}</Text>}
          <View style={styles.buttons}>
            <Button label={t("common.cancel")} variant="secondary" onPress={onClose} style={styles.flex} />
            <Button
              testID="bio-editor-save"
              label={t("myProfile.bioSave")}
              onPress={() => saveMutation.mutate()}
              loading={saveMutation.isPending}
              style={styles.flex}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: scrim(0.35) },
  sheet: { padding: spacing.lg, gap: spacing.md, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingBottom: spacing.xxl },
  input: { minHeight: 96, borderRadius: radius.md, padding: spacing.md, textAlignVertical: "top", ...typography.body },
  buttons: { flexDirection: "row", gap: spacing.md },
  flex: { flex: 1 },
});
