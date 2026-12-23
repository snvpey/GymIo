import { BackLink } from "@/components/BackLink";
import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { showAlert } from "@/utils/alert";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { EmptyState } from "@/components/EmptyState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Stepper } from "@/components/Stepper";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { SegmentedControl } from "@/components/SegmentedControl";
import { BodyMap, BodyMapView, MuscleSelectionState } from "@/components/BodyMap";
import { useBodyGestureLock } from "@/components/body3d/useBodyGestureLock";
import { IntelligenceGlow } from "@/components/motion/IntelligenceGlow";
import { ProgressBar } from "@/components/motion/Loader";
import { muscleService } from "@/services/muscleService";
import {
  ProposedExercise,
  recommendationService,
  VarietyPreference,
  WorkoutBuilderResult,
} from "@/services/recommendationService";
import { programService } from "@/services/programService";
import { formatBuilderWarning } from "./builderWarnings";
import {
  addExercise,
  alternativesForDay,
  draftFromResult,
  moveExercise,
  ProgramDraft,
  removeDay,
  removeExercise,
  replaceExercise,
  savableDays,
  toCreateProgramInput,
} from "./programDraft";
import { exerciseDisplayName } from "@/i18n/catalogNames";

export function WorkoutBuilderScreen({ onBack, onCreated }: { onBack: () => void; onCreated: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [bodyView, setBodyView] = useState<BodyMapView>("front");
  // True while a finger is on the 3D body: the scroll pauses so the body can be handled.
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const [sessionsPerWeek, setSessionsPerWeek] = useState(3);
  const [averageDuration, setAverageDuration] = useState(45);
  const [variety, setVariety] = useState<VarietyPreference>("HIGH");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WorkoutBuilderResult | null>(null);
  const [variationSeed, setVariationSeed] = useState(0);

  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  const generateMutation = useMutation({
    mutationFn: (seed: number) =>
      recommendationService.generateWorkoutBuilder({
        targetMuscleCodes: selectedMuscles,
        sessionsPerWeek,
        averageSessionDurationMinutes: averageDuration,
        varietyPreference: variety,
        variationSeed: seed,
      }),
    onSuccess: (data, seed) => {
      setResult(data);
      setVariationSeed(seed);
    },
    onError: () => setError(t("builder.generateError")),
  });

  const toggleMuscle = (code: string) => {
    setSelectedMuscles((current) => (current.includes(code) ? current.filter((c) => c !== code) : [...current, code]));
  };

  const onSubmit = () => {
    setError(null);
    if (selectedMuscles.length === 0) {
      setError(t("builder.noMuscleSelected"));
      return;
    }
    generateMutation.mutate(0);
  };

  const onRegenerate = () => {
    setError(null);
    generateMutation.mutate(variationSeed + 1);
  };

  return (
    <ScrollView
      scrollEnabled={!bodyLocked}
      style={[styles.container, { backgroundColor: tokens.groupedBackground }]}
      contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingBottom: spacing.xl }}>
      <BackLink label={t("builder.back")} onPress={onBack} />

      <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("builder.title")}</Text>

      <FadeSlideIn index={0}>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>{t("builder.targetMuscles")}</Text>
        <BodyMap
          muscles={musclesQuery.data ?? []}
          selection={Object.fromEntries(
            selectedMuscles.map((code) => [code, "main" as MuscleSelectionState]),
          )}
          onToggle={toggleMuscle}
          view={bodyView}
          onViewChange={setBodyView}
        />
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <Card>
          <Text style={[styles.label, { color: tokens.textSecondary, marginTop: 0 }]}>{t("builder.sessionsPerWeek")}</Text>
          {/* GYM-236: chosen with − and + so the value always stays in range. */}
          <Stepper
            testID="builder-sessions-per-week"
            value={sessionsPerWeek}
            onChange={setSessionsPerWeek}
            min={1}
            max={7}
            accessibilityLabel={t("builder.sessionsPerWeek")}
          />
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <Text style={[styles.label, { color: tokens.textSecondary }]}>{t("builder.averageDuration")}</Text>
          <Stepper
            testID="builder-average-duration"
            value={averageDuration}
            onChange={setAverageDuration}
            min={15}
            max={150}
            step={5}
            format={(n) => t("workouts.metaMinutes", { count: n })}
            accessibilityLabel={t("builder.averageDuration")}
          />
        </Card>
      </FadeSlideIn>

      <FadeSlideIn index={2}>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>{t("builder.variety")}</Text>
        <SegmentedControl
          options={[
            { value: "LOW" as VarietyPreference, label: t("builder.varietyLow") },
            { value: "HIGH" as VarietyPreference, label: t("builder.varietyHigh") },
          ]}
          value={variety}
          onChange={setVariety}
        />
      </FadeSlideIn>

      {error && <Text style={{ color: tokens.error, marginTop: spacing.md }}>{error}</Text>}

      {/* Apple Intelligence glow (motion.dev apple-intelligence) around the generator: calm while
          idle, brighter and faster while the backend composes the program. */}
      <IntelligenceGlow
        active={generateMutation.isPending}
        borderRadius={18}
        innerBackground={tokens.surface}
        style={styles.submitButton}>
        <Pressable
          onPress={onSubmit}
          disabled={generateMutation.isPending}
          accessibilityRole="button"
          accessibilityState={{ busy: generateMutation.isPending }}
          testID="builder-generate"
          style={({ pressed }) => [styles.generateButton, { backgroundColor: tokens.accent }, pressed && { opacity: 0.7 }]}>
          <Ionicons name="sparkles" size={18} color={tokens.onAccent} />
          <Text style={[styles.generateLabel, { color: tokens.onAccent }]}>
            {generateMutation.isPending ? t("builder.generatingTitle") : t("builder.submit")}
          </Text>
        </Pressable>
        {generateMutation.isPending && (
          <View style={styles.generatingBody}>
            <ProgressBar height={3} />
            <Text style={{ color: tokens.textSecondary, ...typography.caption, textAlign: "center" }}>
              {t("builder.generatingSubtitle")}
            </Text>
          </View>
        )}
      </IntelligenceGlow>

      {result && (
        <ProgramProposal
          result={result}
          averageDuration={averageDuration}
          regenerating={generateMutation.isPending}
          onRegenerate={onRegenerate}
          onSaved={onCreated}
        />
      )}

      <SavedPrograms />
    </ScrollView>
  );
}

function ProgramProposal({
  result,
  averageDuration,
  regenerating,
  onRegenerate,
  onSaved,
}: {
  result: WorkoutBuilderResult;
  averageDuration: number | null;
  regenerating: boolean;
  onRegenerate: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState<ProgramDraft>(() => draftFromResult(result));
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(() => t("builder.defaultProgramName", { count: result.sessions.length }));
  const [picker, setPicker] = useState<{ dayIndex: number; exerciseIndex: number | null } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // A new proposal (first generation or "régénérer") resets the edits made on the previous one.
  useEffect(() => {
    setDraft(draftFromResult(result));
    setEditing(false);
    setPicker(null);
  }, [result]);

  const saveMutation = useMutation({
    mutationFn: () => programService.create(toCreateProgramInput(draft, name, averageDuration)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      onSaved();
    },
    onError: () => setSaveError(t("builder.saveError")),
  });

  const save = () => {
    setSaveError(null);
    if (!name.trim()) {
      setSaveError(t("builder.programNameRequired"));
      return;
    }
    if (savableDays(draft).length === 0) {
      setSaveError(t("builder.nothingToSave"));
      return;
    }
    saveMutation.mutate();
  };

  const pick = (exercise: ProposedExercise) => {
    if (!picker) return;
    setDraft((current) =>
      picker.exerciseIndex === null
        ? addExercise(current, picker.dayIndex, exercise)
        : replaceExercise(current, picker.dayIndex, picker.exerciseIndex, exercise),
    );
    setPicker(null);
  };

  const empty = draft.days.length === 0 || draft.days.every((day) => day.exercises.length === 0);

  return (
    <View style={styles.resultsSection}>
      {result.warnings.length > 0 && (
        <Card>
          {result.warnings.map((warning) => (
            <Text key={warning} style={{ color: tokens.error }}>
              {t("builder.warningPrefix")}: {formatBuilderWarning(warning, t)}
            </Text>
          ))}
        </Card>
      )}

      {empty && !editing ? (
        <EmptyState icon="calendar-outline" message={t("builder.noSessions")} />
      ) : (
        draft.days.map((day, dayIndex) => (
          <FadeSlideIn key={dayIndex} index={dayIndex}>
            <View style={styles.dayHeader}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>
                {t("builder.day", { number: dayIndex + 1 })}
              </Text>
              {editing && draft.days.length > 1 && (
                <Pressable onPress={() => setDraft((current) => removeDay(current, dayIndex))} hitSlop={8}>
                  <Text style={[styles.smallAction, { color: tokens.error }]}>{t("builder.removeDay")}</Text>
                </Pressable>
              )}
            </View>
            <Card>
              {day.exercises.length === 0 && (
                <Text style={{ color: tokens.textSecondary }}>{t("builder.emptyDay")}</Text>
              )}
              {day.exercises.map((exercise, exerciseIndex) => (
                <View key={exercise.exerciseId}>
                  {exerciseIndex > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
                  <View style={styles.exerciseRow}>
                    <Text style={[styles.exerciseName, { color: tokens.textPrimary }]}>
                      {exerciseIndex + 1}. {exerciseDisplayName(exercise.code, exercise.name)}
                    </Text>
                    {editing && (
                      <View style={styles.rowActions}>
                        <IconAction
                          icon="chevron-up"
                          label={t("builder.moveUp")}
                          disabled={exerciseIndex === 0}
                          onPress={() => setDraft((current) => moveExercise(current, dayIndex, exerciseIndex, -1))}
                        />
                        <IconAction
                          icon="chevron-down"
                          label={t("builder.moveDown")}
                          disabled={exerciseIndex === day.exercises.length - 1}
                          onPress={() => setDraft((current) => moveExercise(current, dayIndex, exerciseIndex, 1))}
                        />
                        <IconAction
                          icon="swap-horizontal"
                          label={t("builder.replace")}
                          onPress={() => setPicker({ dayIndex, exerciseIndex })}
                        />
                        <IconAction
                          icon="close"
                          label={t("builder.remove")}
                          onPress={() => setDraft((current) => removeExercise(current, dayIndex, exerciseIndex))}
                        />
                      </View>
                    )}
                  </View>
                  {picker?.dayIndex === dayIndex && picker.exerciseIndex === exerciseIndex && (
                    <AlternativesList
                      alternatives={alternativesForDay(draft, dayIndex, result.alternatives)}
                      onPick={pick}
                      onCancel={() => setPicker(null)}
                    />
                  )}
                </View>
              ))}
              {editing && (
                <>
                  <Pressable onPress={() => setPicker({ dayIndex, exerciseIndex: null })} style={styles.addRow}>
                    <Ionicons name="add-circle-outline" size={18} color={tokens.accent} />
                    <Text style={{ color: tokens.accent }}>{t("builder.addExercise")}</Text>
                  </Pressable>
                  {picker?.dayIndex === dayIndex && picker.exerciseIndex === null && (
                    <AlternativesList
                      alternatives={alternativesForDay(draft, dayIndex, result.alternatives)}
                      onPick={pick}
                      onCancel={() => setPicker(null)}
                    />
                  )}
                </>
              )}
            </Card>
          </FadeSlideIn>
        ))
      )}

      {!empty && (
        <Card>
          <Text style={[styles.label, { color: tokens.textSecondary, marginTop: 0 }]}>{t("builder.programName")}</Text>
          <TextInput
            style={[styles.input, { color: tokens.textPrimary }]}
            value={name}
            onChangeText={setName}
            maxLength={120}
          />
        </Card>
      )}

      {saveError && <Text style={{ color: tokens.error, marginTop: spacing.md }}>{saveError}</Text>}

      <View style={styles.proposalActions}>
        {!editing ? (
          <>
            <Button
              label={t("builder.accept")}
              onPress={save}
              disabled={empty}
              loading={saveMutation.isPending}
              style={styles.actionButton}
            />
            <Button
              label={t("builder.modify")}
              variant="secondary"
              onPress={() => setEditing(true)}
              disabled={saveMutation.isPending}
              style={styles.actionButton}
            />
          </>
        ) : (
          <>
            <Button
              label={t("builder.save")}
              onPress={save}
              disabled={empty}
              loading={saveMutation.isPending}
              style={styles.actionButton}
            />
            <Button
              label={t("builder.cancelEdits")}
              variant="secondary"
              onPress={() => {
                setDraft(draftFromResult(result));
                setEditing(false);
                setPicker(null);
              }}
              disabled={saveMutation.isPending}
              style={styles.actionButton}
            />
          </>
        )}
        <Button
          label={t("builder.regenerate")}
          variant="plain"
          onPress={onRegenerate}
          disabled={regenerating || saveMutation.isPending}
          style={styles.actionButton}
        />
      </View>
    </View>
  );
}

function IconAction({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={styles.iconAction}>
      <Ionicons name={icon} size={18} color={disabled ? tokens.separator : tokens.textSecondary} />
    </Pressable>
  );
}

function AlternativesList({
  alternatives,
  onPick,
  onCancel,
}: {
  alternatives: ProposedExercise[];
  onPick: (exercise: ProposedExercise) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  return (
    <View style={[styles.picker, { borderColor: tokens.separator }]}>
      {alternatives.length === 0 ? (
        <Text style={{ color: tokens.textSecondary }}>{t("builder.noAlternatives")}</Text>
      ) : (
        alternatives.slice(0, 12).map((candidate) => (
          <Pressable key={candidate.exerciseId} onPress={() => onPick(candidate)} style={styles.pickerRow}>
            <Text style={{ color: tokens.textPrimary }}>{exerciseDisplayName(candidate.code, candidate.name)}</Text>
          </Pressable>
        ))
      )}
      <Pressable onPress={onCancel} style={styles.pickerRow}>
        <Text style={{ color: tokens.accent }}>{t("common.cancel")}</Text>
      </Pressable>
    </View>
  );
}

function SavedPrograms() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const programsQuery = useQuery({ queryKey: ["programs"], queryFn: programService.list });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => programService.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["programs"] }),
  });

  const programs = programsQuery.data ?? [];
  if (programs.length === 0) {
    return null;
  }

  return (
    <View style={styles.resultsSection}>
      <Text style={[styles.label, { color: tokens.textSecondary }]}>{t("builder.savedPrograms")}</Text>
      <Card>
        {programs.map((program, index) => (
          <View key={program.id}>
            {index > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
            <View style={styles.exerciseRow}>
              <Text style={[styles.exerciseName, { color: tokens.textPrimary }]}>
                {program.name} · {t("builder.dayCount", { count: program.dayCount })}
              </Text>
              <IconAction
                icon="trash-outline"
                label={t("builder.deleteProgram")}
                onPress={() =>
                  showAlert(t("builder.deleteProgramTitle"), t("builder.deleteProgramMessage"), [
                    { text: t("common.cancel"), style: "cancel" },
                    { text: t("builder.deleteProgram"), style: "destructive", onPress: () => deleteMutation.mutate(program.id) },
                  ])
                }
              />
            </View>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg },
  title: { ...typography.title, marginBottom: spacing.md },
  label: {
    fontSize: typography.caption.fontSize,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  input: { fontSize: typography.body.fontSize, paddingVertical: spacing.sm },
  divider: { height: 1, marginVertical: spacing.sm },
  submitButton: { marginTop: spacing.lg },
  generateButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, minHeight: 52, paddingHorizontal: spacing.lg, borderRadius: 18 },
  generateLabel: { fontSize: 17, fontWeight: "600" },
  generatingBody: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  resultsSection: { marginTop: spacing.lg },
  dayHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  smallAction: { fontSize: typography.caption.fontSize, marginTop: spacing.lg, marginBottom: spacing.sm },
  exerciseRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  exerciseName: { flex: 1, paddingVertical: spacing.xs },
  rowActions: { flexDirection: "row", gap: spacing.xs },
  iconAction: { padding: 4 },
  addRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingTop: spacing.sm },
  picker: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, marginVertical: spacing.sm },
  pickerRow: { paddingVertical: spacing.xs },
  proposalActions: { marginTop: spacing.lg, gap: spacing.sm },
  actionButton: {},
});
