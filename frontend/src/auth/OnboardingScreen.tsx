import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { authService, ExperienceLevel } from "@/services/authService";
import { Sex, userService } from "@/services/userService";
import { socialService } from "@/services/socialService";
import { StepSlide } from "@/components/motion/StepSlide";
import { DateInput } from "@/components/DateInput";
import { WheelPicker } from "@/components/WheelPicker";
import { AppSwitch } from "@/components/AppSwitch";
import { BrandLoader } from "@/splash/BrandLoader";
import { AvailabilityStatus, useAvailabilityCheck } from "@/hooks/useAvailabilityCheck";
import { isValidPastDate } from "@/utils/validators";
import { useAuthStore } from "./useAuthStore";
import { accountErrorMessage } from "./accountErrors";
import { clearOnboardingProgress, loadOnboardingProgress, saveOnboardingProgress } from "./onboardingProgress";
import { NO_GOALS, SessionGoals, hasAnyGoal } from "@/goals/sessionGoals";
import { SessionGoalsEditor } from "@/goals/SessionGoalsEditor";
import {
  AuthChoiceRow,
  AuthField,
  AuthIntro,
  AuthTextInput,
  AvailabilityIndicator,
  RegisterStepFooter,
  RegisterStepHeader,
} from "./AuthUI";

/**
 * Onboarding shown right after an Apple or Google sign-up (GYM-161), and nothing else until it is
 * finished: the account exists but its profile is incomplete (user.profileComplete === false).
 * Each step is saved on the device, so leaving the app reopens it on the same step. The names
 * Apple or Google returned at the first sign-in (kept by the backend) prefill the identity step.
 *
 * Steps: user name, identity, birth date, measurements, level, public profile (GYM-231: switch on
 * by default, what others will see, changeable in Réglages, Confidentialité), session goals
 * (optional, GYM-212).
 */

export type OnboardingForm = {
  displayName: string;
  firstName: string;
  lastName: string;
  sex: Sex | null;
  birthDate: string | null;
  weightKg: string;
  heightCm: string;
  bodyDataConsent: boolean;
  declaredLevel: ExperienceLevel | null;
  /** GYM-231: « Ton profil est public », switch on by default, part of the sign-up. */
  publicProfile: boolean;
  goals: SessionGoals;
};

const INITIAL_FORM: OnboardingForm = {
  displayName: "",
  firstName: "",
  lastName: "",
  sex: null,
  birthDate: null,
  weightKg: "",
  heightCm: "",
  bodyDataConsent: false,
  declaredLevel: null,
  publicProfile: true,
  goals: NO_GOALS,
};

const STEP_COUNT = 7;
/** GYM-231: the « Ton profil est public » step, just before the (optional) goals. */
const PUBLIC_STEP = 5;
const LAST_STEP = STEP_COUNT - 1;

function toNumber(text: string): number | null {
  const normalized = text.replace(",", ".").trim();
  if (!normalized) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function OnboardingScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const completeOnboarding = useAuthStore((state) => state.completeOnboarding);
  const logout = useAuthStore((state) => state.logout);
  const userId = user?.id ?? null;

  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  // Which way the last step change went: the new step slides in from that side.
  const [direction, setDirection] = useState<1 | -1>(1);
  const [form, setForm] = useState<OnboardingForm>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const loadedFor = useRef<string | null>(null);

  // Resume where the user stopped, else prefill from what Apple or Google gave at sign-up.
  useEffect(() => {
    if (!userId || loadedFor.current === userId) return;
    loadedFor.current = userId;
    let cancelled = false;
    (async () => {
      const saved = await loadOnboardingProgress<OnboardingForm>(userId);
      if (cancelled) return;
      if (saved) {
        setForm({ ...INITIAL_FORM, ...saved.form });
        setStep(Math.min(Math.max(0, saved.step), LAST_STEP));
        setReady(true);
        return;
      }
      const profile = await userService.getProfile().catch(() => null);
      if (cancelled) return;
      setForm({
        ...INITIAL_FORM,
        displayName: user?.displayName ?? "",
        firstName: profile?.firstName ?? "",
        lastName: profile?.lastName ?? "",
      });
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, user?.displayName]);

  // The name generated at sign-up already belongs to this account: it is not "taken" for them.
  const isOwnName = !!user && form.displayName.trim().toLowerCase() === user.displayName.toLowerCase();
  const remoteAvailability = useAvailabilityCheck(isOwnName ? "" : form.displayName, authService.checkDisplayNameAvailability, {
    minLength: 3,
  });
  const displayNameAvailability: AvailabilityStatus = isOwnName ? "available" : remoteAvailability;

  // DateInput only reports a value once all 8 digits are typed, but not that they form a real date.
  const birthDateInvalid = form.birthDate !== null && !isValidPastDate(form.birthDate);

  const canContinueStep0 = form.displayName.trim().length > 0 && displayNameAvailability !== "taken";
  const canContinueStep1 = form.firstName.trim().length > 0 && form.lastName.trim().length > 0;
  const canContinueStep2 = !birthDateInvalid;

  const goToStep = (next: number, dir: 1 | -1) => {
    setError(null);
    setDirection(dir);
    setStep(next);
    if (userId) void saveOnboardingProgress(userId, { step: next, form });
  };

  const goBack = () => goToStep(Math.max(0, step - 1), -1);

  /** `withGoals` false: "Passer" on the goals step, nothing is saved for the goals. */
  const submit = async (withGoals = true) => {
    setError(null);
    setSubmitting(true);
    try {
      // GYM-212: optional, and never a reason to block the end of the onboarding (they can be set
      // again from Progrès).
      if (withGoals && hasAnyGoal(form.goals)) {
        await userService.updateSessionGoals(form.goals).catch(() => undefined);
      }
      // GYM-231: a new account is public. Switched off on that step: made private before the end,
      // and a failure stops here (never public against the user's choice).
      if (!form.publicProfile) {
        const current = await socialService.getSettings();
        await socialService.updateSettings({ ...current, publicProfile: false });
      }
      await completeOnboarding({
        displayName: form.displayName.trim(),
        firstName: form.firstName.trim() || null,
        lastName: form.lastName.trim() || null,
        sex: form.sex,
        birthDate: form.birthDate,
        declaredLevel: form.declaredLevel,
        weightKg: form.bodyDataConsent ? toNumber(form.weightKg) : null,
        heightCm: form.bodyDataConsent ? toNumber(form.heightCm) : null,
        bodyDataConsent: form.bodyDataConsent,
      });
      if (userId) await clearOnboardingProgress(userId);
      // Success: the user is now complete and RootNavigator swaps this screen for the app.
    } catch (e) {
      setError(accountErrorMessage(e, t));
      setSubmitting(false);
    }
  };

  const goNext = () => {
    if (step === LAST_STEP) {
      void submit();
    } else {
      goToStep(step + 1, 1);
    }
  };

  if (!ready) return <BrandLoader />;

  const stepTitles = [
    { title: t("auth.registerStep1Title"), description: t("auth.registerStep1Description") },
    { title: t("auth.registerStep2Title"), description: t("auth.registerStep2Description") },
    { title: t("auth.registerStep3Title"), description: t("auth.registerStep3Description") },
    { title: t("auth.registerStep4Title"), description: t("auth.registerStep4Description") },
    { title: t("auth.registerStep5Title"), description: t("auth.registerStep5Description") },
    { title: t("auth.registerStepPublicTitle"), description: t("auth.registerStepPublicDescription") },
    { title: t("auth.registerStep6Title"), description: t("auth.registerStep6Description") },
  ][step];

  const primaryDisabled =
    submitting || (step === 0 && !canContinueStep0) || (step === 1 && !canContinueStep1) || (step === 2 && !canContinueStep2);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled">
        <View style={{ width: "100%", gap: spacing.xl }}>
          <RegisterStepHeader
            showBack={step > 0}
            onBack={goBack}
            stepLabel={t("auth.stepLabel", { current: step + 1, total: STEP_COUNT })}
          />
          <StepSlide key={step} direction={direction} style={{ width: "100%", gap: spacing.xl }}>
            <AuthIntro title={stepTitles.title} description={stepTitles.description} />

            {step === 0 && (
              <View style={{ gap: spacing.xs, width: "100%" }}>
                <AuthField
                  label={t("auth.displayName")}
                  icon="person-outline"
                  rightAccessory={<AvailabilityIndicator status={displayNameAvailability} />}>
                  <AuthTextInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={form.displayName}
                    onChangeText={(v) => setForm((c) => ({ ...c, displayName: v }))}
                    placeholder={t("auth.displayNamePlaceholder")}
                  />
                </AuthField>
                {displayNameAvailability === "taken" && (
                  <Text style={{ color: tokens.error, fontSize: 12 }}>{t("auth.errorUsernameAlreadyUsed")}</Text>
                )}
                {displayNameAvailability === "available" && (
                  <Text style={{ color: tokens.positive, fontSize: 12 }}>{t("auth.usernameAvailable")}</Text>
                )}
              </View>
            )}

            {step === 1 && (
              <View style={{ width: "100%", gap: spacing.lg }}>
                <AuthField label={t("auth.firstName")}>
                  <AuthTextInput
                    value={form.firstName}
                    onChangeText={(v) => setForm((c) => ({ ...c, firstName: v }))}
                    placeholder={t("auth.firstNamePlaceholder")}
                  />
                </AuthField>
                <AuthField label={t("auth.lastName")}>
                  <AuthTextInput
                    value={form.lastName}
                    onChangeText={(v) => setForm((c) => ({ ...c, lastName: v }))}
                    placeholder={t("auth.lastNamePlaceholder")}
                  />
                </AuthField>
                {/* GYM-154: the body, not a gender. */}
                <View style={{ width: "100%", gap: spacing.sm }}>
                  <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>{t("profile.sex")}</Text>
                  <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("profile.sexHelp")}</Text>
                  <AuthChoiceRow
                    icon="male-outline"
                    label={t("auth.sexMale")}
                    selected={form.sex === "MALE"}
                    onPress={() => setForm((c) => ({ ...c, sex: "MALE" }))}
                  />
                  <AuthChoiceRow
                    icon="female-outline"
                    label={t("auth.sexFemale")}
                    selected={form.sex === "FEMALE"}
                    onPress={() => setForm((c) => ({ ...c, sex: "FEMALE" }))}
                  />
                  <AuthChoiceRow
                    label={t("auth.sexNotSpecified")}
                    selected={form.sex === "NOT_SPECIFIED"}
                    onPress={() => setForm((c) => ({ ...c, sex: "NOT_SPECIFIED" }))}
                  />
                </View>
              </View>
            )}

            {step === 2 && (
              <View style={{ width: "100%", gap: spacing.lg }}>
                <AuthField label={t("auth.birthDate")} icon="calendar-outline">
                  <DateInput
                    style={{ flex: 1, fontSize: 15, fontWeight: "500", padding: 0, color: tokens.textPrimary, borderWidth: 0 }}
                    value={form.birthDate}
                    onChange={(isoDate) => setForm((c) => ({ ...c, birthDate: isoDate }))}
                  />
                </AuthField>
                {birthDateInvalid && (
                  <Text style={{ color: tokens.error, fontSize: 12 }}>{t("auth.errorBirthDateInvalid")}</Text>
                )}
                <View style={[styles.noteCard, { backgroundColor: tokens.surface }]}>
                  <Text style={{ color: tokens.textSecondary, fontSize: 15 }}>●</Text>
                  <Text style={{ flex: 1, color: tokens.textSecondary, fontSize: 13, lineHeight: 18 }}>
                    {t("auth.registerStep3Privacy")}
                  </Text>
                </View>
              </View>
            )}

            {step === 3 && (
              <View style={{ width: "100%", gap: spacing.lg }}>
                <View style={styles.wheelRow}>
                  <View style={styles.wheelColumn}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500", marginBottom: spacing.sm }}>
                      {t("auth.weightKg")}
                    </Text>
                    <WheelPicker
                      value={toNumber(form.weightKg)}
                      onChange={(v) => setForm((c) => ({ ...c, weightKg: String(v) }))}
                      min={30}
                      max={200}
                      step={1}
                      unit={t("units.kg")}
                    />
                  </View>
                  <View style={styles.wheelColumn}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500", marginBottom: spacing.sm }}>
                      {t("auth.heightCm")}
                    </Text>
                    <WheelPicker
                      value={toNumber(form.heightCm)}
                      onChange={(v) => setForm((c) => ({ ...c, heightCm: String(v) }))}
                      min={100}
                      max={230}
                      step={1}
                      unit={t("units.cm")}
                    />
                  </View>
                </View>
                <View style={[styles.tipCard, { backgroundColor: tokens.surface }]}>
                  <Text style={{ color: tokens.textSecondary, fontSize: 13, fontWeight: "600" }}>
                    {t("auth.registerStep4TipLabel")}
                  </Text>
                  <Text style={{ color: tokens.textPrimary, fontSize: 13, lineHeight: 18 }}>{t("auth.registerStep4Tip")}</Text>
                </View>
                {/* Explicit BODY_DATA consent (KAN-106). Off by default: leaving it off still lets the
                    user finish signing up, the measurements are simply not sent. */}
                <View style={[styles.tipCard, styles.consentRow, { backgroundColor: tokens.surface }]}>
                  <Text style={{ flex: 1, color: tokens.textPrimary, fontSize: 13, fontWeight: "600" }}>
                    {t("privacy.bodyDataConsentTitle")}
                  </Text>
                  <AppSwitch
                    testID="register-body-data-consent"
                    value={form.bodyDataConsent}
                    onValueChange={(v) => setForm((c) => ({ ...c, bodyDataConsent: v }))}
                    accessibilityLabel={t("privacy.bodyDataConsentTitle")}
                  />
                </View>
              </View>
            )}

            {step === 4 && (
              <View style={{ width: "100%", gap: spacing.sm }}>
                <AuthChoiceRow
                  icon="leaf-outline"
                  label={t("auth.levelBeginner")}
                  description={t("auth.levelBeginnerDescription")}
                  selected={form.declaredLevel === "BEGINNER"}
                  onPress={() => setForm((c) => ({ ...c, declaredLevel: "BEGINNER" }))}
                />
                <AuthChoiceRow
                  icon="barbell-outline"
                  label={t("auth.levelIntermediate")}
                  description={t("auth.levelIntermediateDescription")}
                  selected={form.declaredLevel === "INTERMEDIATE"}
                  onPress={() => setForm((c) => ({ ...c, declaredLevel: "INTERMEDIATE" }))}
                />
                <AuthChoiceRow
                  icon="trophy-outline"
                  label={t("auth.levelAdvanced")}
                  description={t("auth.levelAdvancedDescription")}
                  selected={form.declaredLevel === "ADVANCED"}
                  onPress={() => setForm((c) => ({ ...c, declaredLevel: "ADVANCED" }))}
                />
              </View>
            )}

            {step === PUBLIC_STEP && (
              <View style={{ width: "100%", gap: spacing.md }}>
                <View style={[styles.tipCard, styles.consentRow, { backgroundColor: tokens.surface }]}>
                  <Text style={{ flex: 1, color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }}>
                    {t("social.publicProfile")}
                  </Text>
                  <AppSwitch
                    testID="onboarding-public-profile"
                    value={form.publicProfile}
                    onValueChange={(v) => setForm((c) => ({ ...c, publicProfile: v }))}
                    accessibilityLabel={t("social.publicProfile")}
                  />
                </View>
                <Text testID="onboarding-public-explanation" style={{ color: tokens.textPrimary, fontSize: 13, lineHeight: 18 }}>
                  {form.publicProfile ? t("auth.registerStepPublicOn") : t("auth.registerStepPublicOff")}
                </Text>
                <Text style={{ color: tokens.textSecondary, fontSize: 13, lineHeight: 18 }}>{t("social.neverVisible")}</Text>
                <Text testID="onboarding-public-where" style={{ color: tokens.textSecondary, fontSize: 13, lineHeight: 18 }}>
                  {t("auth.registerStepPublicWhere")}
                </Text>
              </View>
            )}

            {step === LAST_STEP && (
              <SessionGoalsEditor goals={form.goals} onChange={(goals) => setForm((c) => ({ ...c, goals }))} />
            )}

            {submitting && (
              <View style={styles.savingRow}>
                <ActivityIndicator color={tokens.textSecondary} />
                <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("auth.onboardingSaving")}</Text>
              </View>
            )}

            {error && <Text style={{ color: tokens.error, fontSize: 13 }}>{error}</Text>}
          </StepSlide>
        </View>

        <View style={{ width: "100%", gap: spacing.lg }}>
          <RegisterStepFooter
            step={step}
            totalSteps={STEP_COUNT}
            primaryLabel={step === LAST_STEP ? t("auth.finish") : t("auth.continue")}
            onPrimaryPress={goNext}
            primaryDisabled={primaryDisabled}
          />
          {/* GYM-212: the goals are optional, "Passer" ends the onboarding without them. */}
          {step === LAST_STEP && (
            <Pressable
              testID="onboarding-skip-goals"
              onPress={() => void submit(false)}
              disabled={submitting}
              hitSlop={8}
              accessibilityRole="button"
              style={{ alignItems: "center" }}>
              <Text style={{ color: tokens.textSecondary, fontSize: 13, fontWeight: "600" }}>{t("auth.skip")}</Text>
            </Pressable>
          )}
          {/* Wrong Apple or Google account picked: the only way out of the onboarding. */}
          {step === 0 && (
            <Pressable onPress={logout} hitSlop={8} style={{ alignItems: "center" }}>
              <Text style={{ color: tokens.textSecondary, fontSize: 13, fontWeight: "600" }}>{t("auth.onboardingOtherAccount")}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
    gap: spacing.xxl,
  },
  noteCard: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: 14,
    borderRadius: radius.md,
    width: "100%",
  },
  tipCard: {
    gap: 4,
    padding: 14,
    borderRadius: radius.md,
    width: "100%",
  },
  consentRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  wheelRow: { flexDirection: "row", gap: spacing.md, width: "100%" },
  wheelColumn: { flex: 1 },
  savingRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingTop: spacing.sm },
});
