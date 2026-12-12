import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { EditableField } from "@/components/EditableField";
import { AuthChoiceRow } from "@/auth/AuthUI";
import { DateInput } from "@/components/DateInput";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { StatusButton, useProcessStatus } from "@/components/motion/StatusButton";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { ExperienceLevel, Sex, UpdateProfileInput, UserProfile, userService } from "@/services/userService";
import { PROFILE_CARD_PADDING, PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW, PROFILE_ROW_PADDING_VERTICAL } from "../profileDesign";
import { formatCalendarDate } from "@/utils/format";
import { SegmentedControl } from "@/components/SegmentedControl";
import { BodyVariant } from "@/components/body3d/bodyModel";
import { useBodyModelChoice } from "@/components/body3d/useBodyVariant";
import { appLocale } from "@/i18n";
import { findLanguage } from "@/i18n/languages";

type FieldKey = "displayName" | "firstName" | "lastName" | "birthDate" | "sex" | "declaredLevel";

// GYM-154: the body, not a gender. A never answered question shows "Non précisé".
const SEX_OPTIONS: { value: Sex; labelKey: string }[] = [
  { value: "MALE", labelKey: "profile.sexMale" },
  { value: "FEMALE", labelKey: "profile.sexFemale" },
  { value: "NOT_SPECIFIED", labelKey: "profile.sexNotSpecified" },
];

const LEVEL_OPTIONS: { value: ExperienceLevel | null; labelKey: string }[] = [
  { value: null, labelKey: "profile.levelUnspecified" },
  { value: "BEGINNER", labelKey: "profile.levelBeginner" },
  { value: "INTERMEDIATE", labelKey: "profile.levelIntermediate" },
  { value: "ADVANCED", labelKey: "profile.levelAdvanced" },
];

/**
 * "Identité" tab of the shared Profile hero+tabs screen (see ProfileHomeScreen). Follows the
 * updated Figma "Profil — Identité" frame's three card groups (INFORMATIONS PERSONNELLES /
 * PRÉFÉRENCES / PRÉFÉRENCES PERSONNELLES), fed by the same profile fields the old standalone
 * ProfileIdentityScreen used.
 *
 * The Figma's "Langue" (Français) and "Unités" (Métriques) rows in PRÉFÉRENCES have no backend
 * toggle behind them - the app only ever runs in French with metric units, so these are shown as
 * plain non-interactive facts (no chevron) instead of a fake picker that would go nowhere.
 */
export function IdentityTab({ profile }: { profile: UserProfile }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const bodyChoice = useBodyModelChoice((state) => state.choice);
  const setBodyChoice = useBodyModelChoice((state) => state.setChoice);
  const loadBodyChoice = useBodyModelChoice((state) => state.load);
  useEffect(() => {
    loadBodyChoice();
  }, [loadBodyChoice]);
  // GYM-155: with "non précisé" (or no answer) the person picks the mannequin themselves.
  const showBodyChoice = profile.sex !== "MALE" && profile.sex !== "FEMALE";

  const [values, setValues] = useState<UpdateProfileInput>({
    displayName: profile.displayName,
    firstName: profile.firstName,
    lastName: profile.lastName,
    birthDate: profile.birthDate,
    sex: profile.sex,
    declaredLevel: profile.declaredLevel,
  });
  const [editingField, setEditingField] = useState<FieldKey | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const snapshot = useRef<UpdateProfileInput | null>(null);

  const lastProfileId = useRef<string | null>(null);
  useEffect(() => {
    if (profile.id !== lastProfileId.current) {
      setValues({
        displayName: profile.displayName,
        firstName: profile.firstName,
        lastName: profile.lastName,
        birthDate: profile.birthDate,
        sex: profile.sex,
        declaredLevel: profile.declaredLevel,
      });
      lastProfileId.current = profile.id;
    }
  }, [profile]);

  const updateMutation = useMutation({
    mutationFn: (input: UpdateProfileInput) => userService.updateProfile(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(["profile"], updated);
      setEditingField(null);
      setShowSuccess(true);
    },
  });

  const startEdit = (field: FieldKey) => {
    snapshot.current = { ...values };
    setEditingField(field);
  };

  const cancelEdit = () => {
    if (snapshot.current) setValues(snapshot.current);
    setEditingField(null);
  };

  const [savedAt, setSavedAt] = useState(0);
  const saveStatus = useProcessStatus({ ...updateMutation, submittedAt: savedAt });
  const save = () => {
    setSavedAt(Date.now());
    updateMutation.mutate(values);
  };

  return (
    <View style={styles.container}>
      <FadeSlideIn index={0}>
        <Text style={[styles.introTitle, { color: tokens.textPrimary }]}>{t("profile.identityIntroTitle")}</Text>
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.sectionPersonalInfo")}</Text>
        <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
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
            displayValue={values.birthDate ? formatCalendarDate(values.birthDate) : t("profile.notSpecified")}
            isEditing={editingField === "birthDate"}
            onStartEdit={() => startEdit("birthDate")}
            onConfirm={save}
            onCancel={cancelEdit}>
            <DateInput style={styles.input} value={values.birthDate} onChange={(isoDate) => setValues((c) => ({ ...c, birthDate: isoDate }))} />
          </EditableField>
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <EditableField
            label={t("profile.sex")}
            displayValue={t(SEX_OPTIONS.find((o) => o.value === values.sex)?.labelKey ?? "profile.sexUnspecified")}
            isEditing={editingField === "sex"}
            onStartEdit={() => startEdit("sex")}
            onConfirm={save}
            onCancel={cancelEdit}>
            {/* Rows rather than a segmented control: "Je préfère ne pas préciser" does not fit a
                third of the width, and nothing is pre-selected when the question was never answered. */}
            <View style={{ gap: spacing.sm }}>
              <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("profile.sexHelp")}</Text>
              {SEX_OPTIONS.map((o) => (
                <AuthChoiceRow
                  key={o.value}
                  label={t(o.labelKey)}
                  selected={values.sex === o.value}
                  onPress={() => setValues((c) => ({ ...c, sex: o.value }))}
                />
              ))}
            </View>
          </EditableField>
          {showBodyChoice && (
            <>
              <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
              <View style={styles.choiceRow} testID="profile-body-model">
                <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("profile.bodyModel")}</Text>
                <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("profile.bodyModelHelp")}</Text>
                <SegmentedControl<BodyVariant>
                  options={[
                    { value: "male", label: t("profile.bodyModelMale") },
                    { value: "female", label: t("profile.bodyModelFemale") },
                  ]}
                  value={bodyChoice}
                  onChange={setBodyChoice}
                />
              </View>
            </>
          )}
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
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
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={2}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.sectionPreferences")}</Text>
        <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
          <View style={styles.staticRow}>
            <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("profile.preferencesLanguage")}</Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 15 }}>{findLanguage(appLocale())?.nativeName}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <View style={styles.staticRow}>
            <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("profile.preferencesUnits")}</Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 15 }}>{t("profile.preferencesUnitsValue")}</Text>
          </View>
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={3}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.sectionPersonalPreferences")}</Text>
        <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
          <EditableField
            label={t("profile.declaredLevel")}
            displayValue={t(LEVEL_OPTIONS.find((o) => o.value === values.declaredLevel)?.labelKey ?? "profile.levelUnspecified")}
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
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          {/* KAN-39 : niveau calculé par le backend, lecture seule, distinct du niveau déclaré. */}
          <View style={styles.staticRow} testID="profile-calculated-level">
            <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("profile.calculatedLevel")}</Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 15 }}>
              {profile.calculatedLevel
                ? t(LEVEL_OPTIONS.find((o) => o.value === profile.calculatedLevel)?.labelKey ?? "profile.levelUnspecified")
                : t("profile.calculatedLevelPending")}
            </Text>
          </View>
          <Text style={[styles.hint, { color: tokens.textSecondary }]}>{t("profile.calculatedLevelHint")}</Text>
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={4}>
        <StatusButton fullWidth status={saveStatus} onPress={save} icon="checkmark" label={t("profile.identityUpdateAction")} loadingLabel={t("common.saving")} successLabel={t("common.saved")} errorLabel={t("common.retry")} style={styles.saveButton} />
      </FadeSlideIn>

      <SuccessOverlay visible={showSuccess} onDone={() => setShowSuccess(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  introTitle: { fontSize: 22, fontWeight: "700", marginBottom: spacing.xs },
  introDescription: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS },
  input: { fontSize: 15, borderWidth: 1, borderRadius: radius.md, padding: spacing.sm },
  divider: { height: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choiceRow: { gap: spacing.sm, paddingHorizontal: PROFILE_CARD_PADDING, paddingVertical: PROFILE_ROW_PADDING_VERTICAL },
  staticRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: PROFILE_CARD_PADDING, paddingVertical: PROFILE_ROW_PADDING_VERTICAL },
  hint: { fontSize: 12, lineHeight: 16, paddingHorizontal: PROFILE_CARD_PADDING, paddingBottom: PROFILE_ROW_PADDING_VERTICAL },
  saveButton: {},
});
