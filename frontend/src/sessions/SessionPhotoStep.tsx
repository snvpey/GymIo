import React, { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { SettingsLink } from "@/components/SettingsLink";
import { PickedMedia, takeSessionPhoto } from "@/services/mediaPicker";
import { mediaService, mediaUploadErrorKey } from "@/services/mediaService";
import { sessionService } from "@/services/sessionService";

type Step = { kind: "ask" } | { kind: "denied" } | { kind: "preview"; photo: PickedMedia };

/**
 * GYM-208: like at the end of a Voi or Lime ride, the end of a session offers a photo. The phone's
 * camera opens full screen; the photo can be taken again, kept, or the step skipped. Always
 * optional: « Passer » is on every state and never asks to confirm. A kept photo is uploaded with
 * the media module and attached to the session; followers only see it if the session is shared.
 */
export function SessionPhotoStep({ sessionId, onDone }: { sessionId: string; onDone: (photoUrl: string | null) => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>({ kind: "ask" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCamera = async () => {
    setError(null);
    const result = await takeSessionPhoto();
    if (result.kind === "denied") setStep({ kind: "denied" });
    else if (result.kind === "picked") setStep({ kind: "preview", photo: result.media });
    // Backing out of the camera keeps the current state (ask, or the previous photo).
  };

  const keepPhoto = async (photo: PickedMedia) => {
    setSaving(true);
    setError(null);
    try {
      const uploaded = await mediaService.upload(photo);
      const saved = await sessionService.setPhoto(sessionId, uploaded);
      onDone(saved.photoUrl);
    } catch (uploadError) {
      setError(mediaUploadErrorKey(uploadError) ?? "session.photo.uploadError");
      setSaving(false);
    }
  };

  const skip = (
    <Pressable
      testID="session-photo-skip"
      onPress={() => onDone(null)}
      disabled={saving}
      accessibilityRole="button"
      hitSlop={8}
      style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
      <Text style={{ color: tokens.textSecondary, ...typography.headline }}>{t("session.photo.skip")}</Text>
    </Pressable>
  );

  if (step.kind === "preview") {
    return (
      <View testID="session-photo-preview" style={[styles.preview, { backgroundColor: tokens.groupedBackground }]}>
        <Image source={{ uri: step.photo.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={t("session.photo.previewLabel")} />
        <View style={[styles.previewBar, { backgroundColor: tokens.surface, paddingBottom: insets.bottom + spacing.md }]}>
          {error && <Text style={{ color: tokens.error, ...typography.callout }}>{t(error)}</Text>}
          <View style={styles.previewButtons}>
            <Button label={t("session.photo.retake")} variant="secondary" onPress={openCamera} disabled={saving} style={styles.flex} />
            <Button testID="session-photo-keep" label={t("session.photo.keep")} onPress={() => keepPhoto(step.photo)} loading={saving} style={styles.flex} />
          </View>
          {skip}
        </View>
      </View>
    );
  }

  return (
    <View
      testID="session-photo-step"
      style={[styles.ask, { backgroundColor: tokens.groupedBackground, paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.lg }]}>
      <View style={styles.center}>
        <View style={[styles.icon, { backgroundColor: tokens.surfaceSecondary }]}>
          <Ionicons name="camera-outline" size={48} color={tokens.textPrimary} />
        </View>
        <Text style={[styles.title, { color: tokens.textPrimary }]} accessibilityRole="header">
          {t("session.photo.title")}
        </Text>
        <Text style={{ color: tokens.textSecondary, ...typography.callout, textAlign: "center" }}>{t("session.photo.subtitle")}</Text>
        {step.kind === "denied" && (
          <View style={styles.denied}>
            <Text style={{ color: tokens.textSecondary, ...typography.callout, textAlign: "center" }}>{t("session.photo.cameraDenied")}</Text>
            <SettingsLink testID="session-photo-settings" />
          </View>
        )}
      </View>
      <View style={styles.actions}>
        <Button testID="session-photo-take" label={t("session.photo.take")} onPress={openCamera} />
        {skip}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: "space-between" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  icon: { width: 112, height: 112, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  title: { ...typography.title, textAlign: "center" },
  denied: { alignItems: "center", gap: spacing.xs, marginTop: spacing.md },
  actions: { gap: spacing.sm },
  skip: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  preview: { flex: 1, justifyContent: "flex-end" },
  previewBar: { padding: spacing.lg, gap: spacing.sm, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  previewButtons: { flexDirection: "row", gap: spacing.md },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
});
