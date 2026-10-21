import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { LoadingState } from "@/components/LoadingState";
import { EmptyState } from "@/components/EmptyState";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { SegmentedControl } from "@/components/SegmentedControl";
import { BodyMap, BodyMapView, MuscleSelectionState } from "@/components/BodyMap";
import { muscleService } from "@/services/muscleService";
import { recommendationService, VarietyPreference, WorkoutBuilderResult } from "@/services/recommendationService";
import { workoutService } from "@/services/workoutService";
import { formatBuilderWarning } from "./builderWarnings";

export function WorkoutBuilderScreen({ onBack, onCreated }: { onBack: () => void; onCreated: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [bodyView, setBodyView] = useState<BodyMapView>("front");
  const [sessionsPerWeek, setSessionsPerWeek] = useState("3");
  const [averageDuration, setAverageDuration] = useState("45");
  const [variety, setVariety] = useState<VarietyPreference>("HIGH");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WorkoutBuilderResult | null>(null);

  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll });

  const generateMutation = useMutation({
    mutationFn: () =>
      recommendationService.generateWorkoutBuilder({
        targetMuscleCodes: selectedMuscles,
        sessionsPerWeek: Number(sessionsPerWeek),
        averageSessionDurationMinutes: Number(averageDuration),
        varietyPreference: variety,
      }),
    onSuccess: setResult,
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
    generateMutation.mutate();
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.groupedBackground }]}
      contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingBottom: spacing.xl }}>
      <Pressable onPress={onBack}>
        <Text style={[styles.backLink, { color: tokens.accent }]}>{"‹ " + t("builder.back")}</Text>
      </Pressable>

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
          <TextInput
            style={[styles.input, { color: tokens.textPrimary }]}
            keyboardType="number-pad"
            value={sessionsPerWeek}
            onChangeText={setSessionsPerWeek}
          />
          <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
          <Text style={[styles.label, { color: tokens.textSecondary }]}>{t("builder.averageDuration")}</Text>
          <TextInput
            style={[styles.input, { color: tokens.textPrimary }]}
            keyboardType="number-pad"
            value={averageDuration}
            onChangeText={setAverageDuration}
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

      <Button
        label={t("builder.submit")}
        onPress={onSubmit}
        disabled={generateMutation.isPending}
        style={styles.submitButton}
      />

      {generateMutation.isPending && <LoadingState message={t("common.loading")} />}

      {result && <WorkoutBuilderResults result={result} onCreated={onCreated} />}
    </ScrollView>
  );
}

function WorkoutBuilderResults({ result, onCreated }: { result: WorkoutBuilderResult; onCreated: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();

  const createMutation = useMutation({
    mutationFn: (sessionIndex: number) => {
      const session = result.sessions[sessionIndex];
      return workoutService.create({
        name: `${t("builder.session")} ${sessionIndex + 1}`,
        exercises: session.exercises.map((exercise) => ({ exerciseId: exercise.exerciseId })),
      });
    },
    onSuccess: onCreated,
  });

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

      {result.sessions.length === 0 || result.sessions.every((session) => session.exercises.length === 0) ? (
        <EmptyState icon="calendar-outline" message={t("builder.noSessions")} />
      ) : (
        result.sessions.map((session, index) => (
          <FadeSlideIn key={session.sessionIndex} index={index}>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>
              {t("builder.session")} {session.sessionIndex + 1}
            </Text>
            <Card>
              {session.exercises.map((exercise, exerciseIndex) => (
                <View key={exercise.exerciseId}>
                  {exerciseIndex > 0 && <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
                  <Text style={{ color: tokens.textPrimary, paddingVertical: spacing.xs }}>
                    {exerciseIndex + 1}. {exercise.name}
                  </Text>
                </View>
              ))}
              <Button
                label={t("builder.createThisWorkout")}
                onPress={() => createMutation.mutate(session.sessionIndex)}
                variant="secondary"
                disabled={createMutation.isPending}
                style={styles.createButton}
              />
            </Card>
          </FadeSlideIn>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg },
  backLink: { fontSize: typography.body.fontSize, marginBottom: spacing.lg },
  title: { ...typography.title, marginBottom: spacing.md },
  label: {
    fontSize: typography.caption.fontSize,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    textTransform: "uppercase",
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  input: { fontSize: typography.body.fontSize, paddingVertical: spacing.sm },
  divider: { height: 1, marginVertical: spacing.sm },
  submitButton: { marginTop: spacing.lg },
  resultsSection: { marginTop: spacing.lg },
  createButton: { marginTop: spacing.sm },
});
