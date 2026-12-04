import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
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
      <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t("physicalConstraints.title")}</Text>
      <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("physicalConstraints.description")}</Text>

      <View style={styles.noticeRow}>
        <Ionicons name="information-circle-outline" size={16} color={tokens.textSecondary} />
        <Text style={{ color: tokens.textSecondary, fontSize: 12, flex: 1 }}>{t("physicalConstraints.medicalNotice")}</Text>
      </View>

      {constraintsQuery.isLoading || !data ? (
        <ActivityIndicator size="small" color={tokens.textSecondary} />
      ) : !data.consentGranted ? (
        <>
          <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("physicalConstraints.consentExplanation")}</Text>
          <Button
            label={t("physicalConstraints.consentAction")}
            onPress={() => consentMutation.mutate(true)}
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
  noticeRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  actions: { gap: spacing.sm },
  divider: { height: 1, marginVertical: spacing.xs },
});
