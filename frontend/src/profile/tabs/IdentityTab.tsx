import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Chip } from "@/components/Chip";
import { EditableField } from "@/components/EditableField";
import { AuthChoiceRow } from "@/auth/AuthUI";
import { DateInput } from "@/components/DateInput";
import { useProcessStatus } from "@/components/motion/StatusButton";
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

/** How long "Enregistré" stays in the save button before the field closes. */
const SUCCESS_VISIBLE_MS = 900;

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
    },
  });

  // The field whose save is in flight or just finished: its button alone shows the save state.
  const [savingField, setSavingField] = useState<FieldKey | null>(null);

  const startEdit = (field: FieldKey) => {
    snapshot.current = { ...values };
    setSavingField(null);
    setEditingField(field);
  };

  const cancelEdit = () => {
    if (snapshot.current) setValues(snapshot.current);
    setEditingField(null);
  };

  const [savedAt, setSavedAt] = useState(0);
  const saveStatus = useProcessStatus({ ...updateMutation, submittedAt: savedAt });
  const save = () => {
    setSavingField(editingField);
    setSavedAt(Date.now());
    updateMutation.mutate(values);
  };

  // GYM-193: the field stays open long enough to show "Enregistré" in its save button, then closes.
  useEffect(() => {
    if (saveStatus !== "success" || !savingField) return undefined;
    const timer = setTimeout(
      () => setEditingField((current) => (current === savingField ? null : current)),
      SUCCESS_VISIBLE_MS,
    );
    return () => clearTimeout(timer);
  }, [saveStatus, savingField]);

  // Each field shows the save state only while it is the one being edited.
  const fieldProps = (field: FieldKey) => ({
    isEditing: editingField === field,
    onStartEdit: () => startEdit(field),
    onConfirm: save,
    onCancel: cancelEdit,
    status: editingField === field && savingField === field ? saveStatus : ("idle" as const),
  });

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
            {...fieldProps("firstName")}>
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
            {...fieldProps("lastName")}>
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
            {...fieldProps("birthDate")}>
            <DateInput style={styles.input} value={values.birthDate} onChange={(isoDate) => setValues((c) => ({ ...c, birthDate: isoDate }))} />
          </EditableField>
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <EditableField
            label={t("profile.sex")}
            displayValue={t(SEX_OPTIONS.find((o) => o.value === values.sex)?.labelKey ?? "profile.sexUnspecified")}
            {...fieldProps("sex")}>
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
            {...fieldProps("displayName")}>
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
            {...fieldProps("declaredLevel")}>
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
          {/* GYM-193: label above the value, like the "Niveau déclaré" row just above, so a long value
              ("Pas encore assez de séances") never runs into the label. */}
          <View style={styles.stackedRow} testID="profile-calculated-level">
            <Text style={[styles.rowLabel, { color: tokens.textSecondary }]}>{t("profile.calculatedLevel")}</Text>
            <Text
              style={[
                styles.rowValue,
                { color: profile.calculatedLevel ? tokens.textPrimary : tokens.textSecondary },
              ]}>
              {profile.calculatedLevel
                ? t(LEVEL_OPTIONS.find((o) => o.value === profile.calculatedLevel)?.labelKey ?? "profile.levelUnspecified")
                : t("profile.calculatedLevelPending")}
            </Text>
            <Text style={[styles.hint, { color: tokens.textSecondary }]}>{t("profile.calculatedLevelHint")}</Text>
          </View>
        </View>
      </FadeSlideIn>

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
  // Same paddings and label style as EditableField's read mode.
  stackedRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowLabel: { fontSize: 13, fontWeight: "600" },
  rowValue: { fontSize: typography.body.fontSize, marginTop: spacing.xs },
  hint: { fontSize: 12, lineHeight: 16, marginTop: spacing.sm },
});
