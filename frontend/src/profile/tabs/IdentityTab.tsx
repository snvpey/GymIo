import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { OptionWheelPicker } from "@/components/WheelPicker";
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

/** GYM-195: a text is saved once the user stops typing for this long (and when the field closes). */
const TYPING_PAUSE_MS = 800;

const EDITABLE_FIELDS: FieldKey[] = ["displayName", "firstName", "lastName", "birthDate", "sex", "declaredLevel"];

function profileValues(profile: UserProfile): UpdateProfileInput {
  return {
    displayName: profile.displayName,
    firstName: profile.firstName,
    lastName: profile.lastName,
    birthDate: profile.birthDate,
    sex: profile.sex,
    declaredLevel: profile.declaredLevel,
  };
}

/** The username is required: an empty one is never sent. */
function isSavable(values: UpdateProfileInput): boolean {
  return values.displayName.trim().length > 0;
}

function differs(a: UpdateProfileInput, b: UpdateProfileInput): boolean {
  return EDITABLE_FIELDS.some((field) => a[field] !== b[field]);
}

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

  const [values, setValues] = useState<UpdateProfileInput>(() => profileValues(profile));
  // The latest values, readable from timers and blur handlers without waiting for a render.
  const valuesRef = useRef<UpdateProfileInput>(values);
  // What the backend holds: nothing is sent when a field ends up unchanged.
  const lastSaved = useRef<UpdateProfileInput>(values);
  const [editingField, setEditingField] = useState<FieldKey | null>(null);

  const lastProfileId = useRef<string | null>(null);
  useEffect(() => {
    if (profile.id !== lastProfileId.current) {
      const fresh = profileValues(profile);
      valuesRef.current = fresh;
      lastSaved.current = fresh;
      setValues(fresh);
      lastProfileId.current = profile.id;
    }
  }, [profile]);

  const updateMutation = useMutation({
    mutationFn: (input: UpdateProfileInput) => userService.updateProfile(input),
    onSuccess: (updated, input) => {
      lastSaved.current = input;
      queryClient.setQueryData(["profile"], updated);
    },
  });

  // GYM-195: every change saves by itself, there is no Enregistrer button. The field that sent
  // the last save shows its state next to its label.
  const [savingField, setSavingField] = useState<FieldKey | null>(null);
  const [savedAt, setSavedAt] = useState(0);
  const saveStatus = useProcessStatus({ ...updateMutation, submittedAt: savedAt });
  const pendingText = useRef<{ field: FieldKey; timer: ReturnType<typeof setTimeout> } | null>(null);

  const send = (field: FieldKey, next: UpdateProfileInput, force = false) => {
    if (!isSavable(next)) return;
    if (!force && !differs(next, lastSaved.current)) return;
    setSavingField(field);
    setSavedAt(Date.now());
    updateMutation.mutate(next);
  };

  const flushPendingText = () => {
    const pending = pendingText.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingText.current = null;
    send(pending.field, valuesRef.current);
  };

  /** A choice (sex, level) saves right away; a text or a date after a short pause in typing. */
  const change = (field: FieldKey, patch: Partial<UpdateProfileInput>, when: "now" | "afterTyping") => {
    const next = { ...valuesRef.current, ...patch };
    valuesRef.current = next;
    setValues(next);
    if (pendingText.current) clearTimeout(pendingText.current.timer);
    pendingText.current = null;
    if (when === "now") {
      send(field, next);
      return;
    }
    pendingText.current = { field, timer: setTimeout(flushPendingText, TYPING_PAUSE_MS) };
  };

  /** Leaving a field saves what is pending; an empty username goes back to the saved one. */
  const closeField = (field: FieldKey) => {
    flushPendingText();
    if (!isSavable(valuesRef.current)) {
      const restored = { ...valuesRef.current, displayName: lastSaved.current.displayName };
      valuesRef.current = restored;
      setValues(restored);
    }
    setEditingField((current) => (current === field ? null : current));
  };

  const startEdit = (field: FieldKey) => {
    flushPendingText();
    setEditingField(field);
  };

  // A change typed just before leaving the tab is still sent.
  useEffect(() => () => flushPendingText(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const fieldProps = (field: FieldKey) => ({
    testID: `profile-field-${field}`,
    isEditing: editingField === field,
    onStartEdit: () => startEdit(field),
    status: savingField === field ? saveStatus : ("idle" as const),
    onRetry: () => send(field, valuesRef.current, true),
  });

  return (
    <View style={styles.container}>
      <FadeSlideIn index={0}>
        <Text style={[styles.introTitle, { color: tokens.textPrimary }]}>{t("profile.identityIntroTitle")}</Text>
        <Text style={[styles.introDescription, { color: tokens.textSecondary }]}>{t("profile.autoSaveHint")}</Text>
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
              onChangeText={(v) => change("firstName", { firstName: v.trim() === "" ? null : v }, "afterTyping")}
              onBlur={() => closeField("firstName")}
              returnKeyType="done"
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
              onChangeText={(v) => change("lastName", { lastName: v.trim() === "" ? null : v }, "afterTyping")}
              onBlur={() => closeField("lastName")}
              returnKeyType="done"
              autoFocus
            />
          </EditableField>
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <EditableField
            label={t("profile.birthDate")}
            displayValue={values.birthDate ? formatCalendarDate(values.birthDate) : t("profile.notSpecified")}
            {...fieldProps("birthDate")}>
            {/* Only a complete date is saved; a half-typed one keeps the saved date. */}
            <DateInput
              style={styles.input}
              value={values.birthDate}
              onChange={(isoDate) => isoDate && change("birthDate", { birthDate: isoDate }, "afterTyping")}
              onBlur={() => closeField("birthDate")}
              autoFocus
            />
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
                  onPress={() => {
                    change("sex", { sex: o.value }, "now");
                    setEditingField(null);
                  }}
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
              onChangeText={(v) => change("displayName", { displayName: v }, "afterTyping")}
              onBlur={() => closeField("displayName")}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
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
            {/* GYM-232: a wheel like the birth date and the measurements, saved on Valider only (not on
                every notch of the wheel); Annuler keeps the saved level. */}
            <LevelWheelEditor
              initial={values.declaredLevel}
              onCancel={() => setEditingField(null)}
              onConfirm={(level) => {
                change("declaredLevel", { declaredLevel: level }, "now");
                setEditingField(null);
              }}
            />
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

/** Value of the wheel for "Non précisé": the native picker has no null value. */
const LEVEL_UNSPECIFIED = "UNSPECIFIED";
type LevelWheelValue = ExperienceLevel | typeof LEVEL_UNSPECIFIED;

/** GYM-232: the declared level on a wheel, with Annuler and Valider. */
export function LevelWheelEditor({
  initial,
  onConfirm,
  onCancel,
}: {
  initial: ExperienceLevel | null;
  onConfirm: (level: ExperienceLevel | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<LevelWheelValue>(initial ?? LEVEL_UNSPECIFIED);
  return (
    <View testID="level-wheel-editor" style={styles.levelEditor}>
      <OptionWheelPicker<LevelWheelValue>
        testID="level-wheel"
        accessibilityLabel={t("profile.declaredLevel")}
        value={draft}
        onChange={setDraft}
        options={LEVEL_OPTIONS.map((option) => ({ value: option.value ?? LEVEL_UNSPECIFIED, label: t(option.labelKey) }))}
      />
      <View style={styles.levelActions}>
        <Button testID="level-wheel-cancel" compact variant="secondary" label={t("common.cancel")} onPress={onCancel} style={styles.levelAction} />
        <Button
          testID="level-wheel-confirm"
          compact
          label={t("common.validate")}
          onPress={() => onConfirm(draft === LEVEL_UNSPECIFIED ? null : draft)}
          style={styles.levelAction}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  levelEditor: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
  levelActions: { flexDirection: "row", gap: spacing.sm },
  levelAction: { flex: 1 },
  container: { gap: spacing.lg },
  introTitle: { fontSize: 22, fontWeight: "700", marginBottom: spacing.xs },
  introDescription: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS },
  input: { fontSize: 15, borderWidth: 1, borderRadius: radius.md, padding: spacing.sm },
  divider: { height: 1 },
  choiceRow: { gap: spacing.sm, paddingHorizontal: PROFILE_CARD_PADDING, paddingVertical: PROFILE_ROW_PADDING_VERTICAL },
  staticRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: PROFILE_CARD_PADDING, paddingVertical: PROFILE_ROW_PADDING_VERTICAL },
  // Same paddings and label style as EditableField's read mode.
  stackedRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowLabel: { fontSize: 13, fontWeight: "600" },
  rowValue: { fontSize: typography.body.fontSize, marginTop: spacing.xs },
  hint: { fontSize: 12, lineHeight: 16, marginTop: spacing.sm },
});
