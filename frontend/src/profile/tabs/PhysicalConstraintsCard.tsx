import React, { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { DetailText, OriginFrame, SharedLayoutModal, measureOrigin } from "@/components/motion/SharedLayoutModal";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { showAlert } from "@/utils/alert";
import { privacyService } from "@/services/privacyService";
import { ApiError } from "@/services/apiClient";
import {
  BodyArea,
  PHYSICAL_CONSTRAINTS_CONSENT,
  PHYSICAL_CONSTRAINTS_CONSENT_REQUIRED,
  physicalConstraintService,
} from "@/services/physicalConstraintService";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW } from "../profileDesign";

const QUERY_KEY = ["physical-constraints"];

/**
 * KAN-76 / BESOIN.md section 41. Body areas the Workout Builder must spare. Sensitive data, so:
 * explicit consent first (the backend refuses any write without it), a closed list of areas (no
 * free text), revoking the consent deletes them after a confirmation, and a visible "not a medical
 * diagnosis" notice.
 */
export function PhysicalConstraintsCard() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();

  const constraintsQuery = useQuery({ queryKey: QUERY_KEY, queryFn: physicalConstraintService.get });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["privacy-consents"] });
  };

  const consentMutation = useMutation({
    mutationFn: (granted: boolean) => privacyService.updateConsent(PHYSICAL_CONSTRAINTS_CONSENT, granted),
    onSuccess: refresh,
    onError: () => showAlert(t("physicalConstraints.saveError")),
  });

  const replaceMutation = useMutation({
    mutationFn: physicalConstraintService.replace,
    onSuccess: (data) => queryClient.setQueryData(QUERY_KEY, data),
    onError: (error: unknown) => {
      const consentMissing = error instanceof ApiError && error.problem.errorCode === PHYSICAL_CONSTRAINTS_CONSENT_REQUIRED;
      showAlert(t(consentMissing ? "physicalConstraints.consentRequiredError" : "physicalConstraints.saveError"));
      refresh();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: physicalConstraintService.deleteAll,
    onSuccess: refresh,
    onError: () => showAlert(t("physicalConstraints.saveError")),
  });

  const titleRef = useRef<React.ComponentRef<typeof View>>(null);
  const [infoOrigin, setInfoOrigin] = useState<OriginFrame | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  // "consent": opened from the accept button, so the explanation is read before agreeing.
  const [askingConsent, setAskingConsent] = useState(false);
  const openInfo = async (forConsent = false) => {
    setAskingConsent(forConsent);
    setInfoOrigin(await measureOrigin(titleRef));
    setInfoOpen(true);
  };

  const data = constraintsQuery.data;
  const busy = consentMutation.isPending || replaceMutation.isPending || deleteMutation.isPending;

  const toggleArea = (area: BodyArea) => {
    if (!data) return;
    const next = data.bodyAreas.includes(area) ? data.bodyAreas.filter((a) => a !== area) : [...data.bodyAreas, area];
    replaceMutation.mutate(next);
  };

  const confirmRevoke = () => {
    showAlert(t("physicalConstraints.revokeConfirmTitle"), t("physicalConstraints.revokeConfirmMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("physicalConstraints.revokeConfirmAction"), style: "destructive", onPress: () => consentMutation.mutate(false) },
    ]);
  };

  const confirmDelete = () => {
    showAlert(t("physicalConstraints.deleteConfirmTitle"), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("physicalConstraints.deleteConfirmAction"), style: "destructive", onPress: () => deleteMutation.mutate() },
    ]);
  };

  return (
    <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
      {/* GYM-151: title and one line at rest; what it is for, the medical notice and what the
          consent covers open from the "i" in a card that grows out of the title row. */}
      <View ref={titleRef} collapsable={false} style={styles.titleRow}>
        <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600", flex: 1 }}>{t("physicalConstraints.title")}</Text>
        <Pressable
          onPress={() => openInfo(false)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t("physicalConstraints.moreInfo")}
          style={styles.infoButton}>
          <Ionicons name="information-circle-outline" size={20} color={tokens.textSecondary} />
        </Pressable>
      </View>
      <Text style={{ color: tokens.textSecondary, fontSize: 13 }} numberOfLines={1}>
        {t("physicalConstraints.shortDescription")}
      </Text>

      <SharedLayoutModal
        visible={infoOpen}
        origin={infoOrigin}
        onClose={() => setInfoOpen(false)}
        icon="information-circle-outline"
        title={t("physicalConstraints.title")}
        footer={
          askingConsent ? (
            <Button
              label={t("physicalConstraints.consentConfirm")}
              onPress={() => {
                consentMutation.mutate(true);
                setInfoOpen(false);
              }}
              disabled={busy}
            />
          ) : undefined
        }>
        <DetailText>{t("physicalConstraints.description")}</DetailText>
        <DetailText muted>{t("physicalConstraints.medicalNotice")}</DetailText>
        <DetailText muted>{t("physicalConstraints.consentExplanation")}</DetailText>
      </SharedLayoutModal>

      {constraintsQuery.isLoading || !data ? (
        <ActivityIndicator size="small" color={tokens.textSecondary} />
      ) : !data.consentGranted ? (
        <>
          <Button
            label={t("physicalConstraints.consentAction")}
            onPress={() => openInfo(true)}
            disabled={busy}
            variant="secondary"
          />
        </>
      ) : (
        <>
          <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "600" }}>{t("physicalConstraints.areasTitle")}</Text>
          <View style={styles.chips}>
            {data.availableBodyAreas.map((area) => (
              <Chip
                key={area}
                label={t(`physicalConstraints.area.${area}`)}
                selected={data.bodyAreas.includes(area)}
                onPress={() => !busy && toggleArea(area)}
              />
            ))}
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <View style={styles.actions}>
            {data.bodyAreas.length > 0 && (
              <Button label={t("physicalConstraints.deleteAction")} onPress={confirmDelete} disabled={busy} variant="secondary" compact />
            )}
            <Button label={t("physicalConstraints.revokeAction")} onPress={confirmRevoke} disabled={busy} variant="secondary" compact />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: PROFILE_CARD_RADIUS, padding: PROFILE_CARD_PADDING, gap: spacing.sm },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  infoButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center", marginRight: -spacing.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  actions: { gap: spacing.sm },
  divider: { height: 1, marginVertical: spacing.xs },
});
