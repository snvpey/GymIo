import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { SegmentedControl } from "@/components/SegmentedControl";
import { EditableField } from "@/components/EditableField";
import { DateInput } from "@/components/DateInput";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { ExperienceLevel, Sex, UpdateProfileInput, userService } from "@/services/userService";
import { ProfileSubScreenHeader } from "./ProfileSubScreenHeader";
import { PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW, profileScreenBackground } from "./profileDesign";

type FieldKey = "displayName" | "firstName" | "lastName" | "birthDate" | "sex" | "declaredLevel";

const SEX_OPTIONS: { value: Sex | null; labelKey: string }[] = [
  { value: null, labelKey: "profile.sexUnspecified" },
  { value: "FEMALE", labelKey: "profile.sexFemale" },
  { value: "MALE", labelKey: "profile.sexMale" },
];

const LEVEL_OPTIONS: { value: ExperienceLevel | null; labelKey: string }[] = [
  { value: null, labelKey: "profile.levelUnspecified" },
  { value: "BEGINNER", labelKey: "profile.levelBeginner" },
  { value: "INTERMEDIATE", labelKey: "profile.levelIntermediate" },
  { value: "ADVANCED", labelKey: "profile.levelAdvanced" },
];

/** Follows the "Identité" frame of the Figma profile mockup - intro block, a labeled card of
 * tap-to-edit fields, and a persistent save action (both the header link and the bottom button
 * commit whatever is in `values`, on top of each field's own inline confirm). */
export function ProfileIdentityScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const queryClient = useQueryClient();

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });

  const [values, setValues] = useState<UpdateProfileInput>({
    displayName: "",
    firstName: null,
    lastName: null,
    birthDate: null,
    sex: null,
    declaredLevel: null,
  });
  const [editingField, setEditingField] = useState<FieldKey | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const snapshot = useRef<UpdateProfileInput | null>(null);

  const initialized = useRef(false);
  useEffect(() => {
    if (profileQuery.data && !initialized.current) {
      setValues({
        displayName: profileQuery.data.displayName,
        firstName: profileQuery.data.firstName,
        lastName: profileQuery.data.lastName,
        birthDate: profileQuery.data.birthDate,
        sex: profileQuery.data.sex,
        declaredLevel: profileQuery.data.declaredLevel,
      });
      initialized.current = true;
    }
  }, [profileQuery.data]);

  const updateMutation = useMutation({
    mutationFn: (input: UpdateProfileInput) => userService.updateProfile(input),
    onSuccess: (profile) => {
      queryClient.setQueryData(["profile"], profile);
      setEditingField(null);
      setShowSuccess(true);
    },
  });

  if (profileQuery.isLoading) {
    return <LoadingState message={t("common.loading")} />;
  }
  if (profileQuery.isError || !profileQuery.data) {
    return <EmptyState icon="alert-circle-outline" message={t("common.error")} />;
  }

  const startEdit = (field: FieldKey) => {
    snapshot.current = { ...values };
    setEditingField(field);
  };

  const cancelEdit = () => {
    if (snapshot.current) setValues(snapshot.current);
    setEditingField(null);
  };

  const save = () => updateMutation.mutate(values);

  const background = profileScreenBackground(mode, tokens.groupedBackground);

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ProfileSubScreenHeader
        title={t("profile.menuIdentity")}
        rightLabel={t("profile.save")}
        onRightPress={save}
        rightDisabled={updateMutation.isPending}
      />
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
        <FadeSlideIn index={0}>
          <Text style={[styles.introTitle, { color: tokens.textPrimary }]}>{t("profile.identityIntroTitle")}</Text>
          <Text style={[styles.introDescription, { color: tokens.textSecondary }]}>
            {t("profile.identityIntroDescription")}
          </Text>
        </FadeSlideIn>

        <FadeSlideIn index={1}>
          <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.sectionPersonalInfo")}</Text>
          <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
            <EditableField
              label={t("profile.displayName")}
              displayValue={values.displayName || t("profile.notSpecified")}
              isEditing={editingField === "displayName"}
              onStartEdit={() => startEdit("displayName")}
              onConfirm={save}
              onCancel={cancelEdit}>
              <TextInput
                style={[styles.input, { color: tokens.textPrimary, borderColor: tokens.separator }]}
                value={values.displayName}
                onChangeText={(v) => setValues((c) => ({ ...c, displayName: v }))}
                autoFocus
              />
            </EditableField>
            <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
            <EditableField
              label={t("profile.firstName")}
              displayValue={values.firstName || t("profile.notSpecified")}
              isEditing={editingField === "firstName"}
              onStartEdit={() => startEdit("firstName")}
              onConfirm={save}
              onCancel={cancelEdit}>
              <TextInput
                style={[styles.input, { color: tokens.textPrimary, borderColor: tokens.separator }]}
                value={values.firstName ?? ""}
                onChangeText={(v) => setValues((c) => ({ ...c, firstName: v.trim() === "" ? null : v }))}
                autoFocus
              />
            </EditableField>
            <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
            <EditableField
              label={t("profile.lastName")}
              displayValue={values.lastName || t("profile.notSpecified")}
              isEditing={editingField === "lastName"}
              onStartEdit={() => startEdit("lastName")}
              onConfirm={save}
              onCancel={cancelEdit}>
              <TextInput
                style={[styles.input, { color: tokens.textPrimary, borderColor: tokens.separator }]}
                value={values.lastName ?? ""}
                onChangeText={(v) => setValues((c) => ({ ...c, lastName: v.trim() === "" ? null : v }))}
                autoFocus
              />
            </EditableField>
            <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
            <EditableField
              label={t("profile.birthDate")}
              displayValue={values.birthDate ?? t("profile.notSpecified")}
              isEditing={editingField === "birthDate"}
              onStartEdit={() => startEdit("birthDate")}
              onConfirm={save}
              onCancel={cancelEdit}>
              <DateInput
                style={styles.input}
                value={values.birthDate}
                onChange={(isoDate) => setValues((c) => ({ ...c, birthDate: isoDate }))}
              />
            </EditableField>
            <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
            <EditableField
              label={t("profile.sex")}
              displayValue={t(SEX_OPTIONS.find((o) => o.value === values.sex)?.labelKey ?? "profile.sexUnspecified")}
              isEditing={editingField === "sex"}
              onStartEdit={() => startEdit("sex")}
              onConfirm={save}
              onCancel={cancelEdit}>
              <SegmentedControl
                options={SEX_OPTIONS.map((o) => ({ value: String(o.value), label: t(o.labelKey) }))}
                value={String(values.sex)}
                onChange={(v) => setValues((c) => ({ ...c, sex: v === "null" ? null : (v as Sex) }))}
              />
            </EditableField>
            <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
            <EditableField
              label={t("profile.declaredLevel")}
              displayValue={t(
                LEVEL_OPTIONS.find((o) => o.value === values.declaredLevel)?.labelKey ?? "profile.levelUnspecified",
              )}
              isEditing={editingField === "declaredLevel"}
              onStartEdit={() => startEdit("declaredLevel")}
              onConfirm={save}
              onCancel={cancelEdit}>
              <View style={styles.chipRow}>
                {LEVEL_OPTIONS.map((option) => (
                  <Chip
                    key={String(option.value)}
                    label={t(option.labelKey)}
                    selected={values.declaredLevel === option.value}
                    onPress={() => setValues((c) => ({ ...c, declaredLevel: option.value }))}
                  />
                ))}
              </View>
            </EditableField>
          </View>
        </FadeSlideIn>

        <FadeSlideIn index={2}>
          <Button
            label={t("profile.save")}
            onPress={save}
            disabled={updateMutation.isPending}
            style={styles.saveButton}
          />
        </FadeSlideIn>
      </ScrollView>

      <SuccessOverlay visible={showSuccess} onDone={() => setShowSuccess(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  introTitle: { fontSize: 24, fontWeight: "700", marginBottom: 4 },
  introDescription: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, marginBottom: spacing.sm },
  // No overflow:"hidden" here - it would clip the shadow. Rows are transparent-background
  // Pressables with no edge-to-edge fill, so unclipped corners never show a square artifact.
  card: { borderRadius: PROFILE_CARD_RADIUS },
  input: { fontSize: 16, borderWidth: 1, borderRadius: 8, padding: spacing.sm },
  divider: { height: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  saveButton: {},
});
