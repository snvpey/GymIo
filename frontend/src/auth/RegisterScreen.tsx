import React, { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { authService, AppleCredentialInput, ExperienceLevel } from "@/services/authService";
import { Sex } from "@/services/userService";
import { StepSlide } from "@/components/motion/StepSlide";
import { DateInput } from "@/components/DateInput";
import { WheelPicker } from "@/components/WheelPicker";
import { AppSwitch } from "@/components/AppSwitch";
import { useAvailabilityCheck } from "@/hooks/useAvailabilityCheck";
import { isValidPastDate } from "@/utils/validators";
import { showAlert } from "@/utils/alert";
import { SocialCredential, useAuthStore } from "./useAuthStore";
import { AppleSignInButton } from "./apple/AppleSignInButton";
import { GoogleSignInButton } from "./google/GoogleSignInButton";
import { accountErrorMessage } from "./accountErrors";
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
 * 6-step sign-up. No e-mail and no password: the last step creates the account with Apple or
 * Google (the e-mail comes from there), then everything filled in the previous steps is saved on
 * the profile before the app opens (useAuthStore.signUpWithSocial).
 *
 * Steps: user name, identity, birth date, measurements, level, Apple/Google.
 */

type SexChoice = "FEMALE" | "MALE" | "OTHER" | null;

type FormState = {
  displayName: string;
  firstName: string;
  lastName: string;
  sexChoice: SexChoice;
  birthDate: string | null;
  weightKg: string;
  heightCm: string;
  bodyDataConsent: boolean;
  declaredLevel: ExperienceLevel | null;
};

const INITIAL_FORM: FormState = {
  displayName: "",
  firstName: "",
  lastName: "",
  sexChoice: null,
  birthDate: null,
  weightKg: "",
  heightCm: "",
  bodyDataConsent: false,
  declaredLevel: null,
};

const STEP_COUNT = 6;
const ACCOUNT_STEP = STEP_COUNT - 1;

function toSex(choice: SexChoice): Sex | null {
  return choice === "FEMALE" || choice === "MALE" ? choice : null;
}

function toNumber(text: string): number | null {
  const normalized = text.replace(",", ".").trim();
  if (!normalized) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function RegisterScreen({ onSwitchToLogin }: { onSwitchToLogin: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const signUpWithSocial = useAuthStore((state) => state.signUpWithSocial);

  const [step, setStep] = useState(0);
  // Which way the last step change went: the new step slides in from that side.
  const [direction, setDirection] = useState<1 | -1>(1);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Checked as the user types, so a taken name is caught before the 5 other steps.
  const displayNameAvailability = useAvailabilityCheck(form.displayName, authService.checkDisplayNameAvailability, {
    minLength: 3,
  });

  // DateInput only reports a value once all 8 digits are typed, but not that they form a real date.
  const birthDateInvalid = form.birthDate !== null && !isValidPastDate(form.birthDate);

  const canContinueStep0 = form.displayName.trim().length > 0 && displayNameAvailability !== "taken";
  const canContinueStep1 = form.firstName.trim().length > 0 && form.lastName.trim().length > 0;
  const canContinueStep2 = !birthDateInvalid;

  const goBack = () => {
    setError(null);
    if (step === 0) {
      onSwitchToLogin();
    } else {
      setDirection(-1);
      setStep((s) => s - 1);
    }
  };
  const goNext = () => {
    setDirection(1);
    setStep((s) => Math.min(s + 1, ACCOUNT_STEP));
  };

  const submit = async (social: SocialCredential) => {
    setError(null);
    setSubmitting(true);
    try {
      await signUpWithSocial(social, {
        displayName: form.displayName.trim(),
        firstName: form.firstName.trim() || null,
        lastName: form.lastName.trim() || null,
        sex: toSex(form.sexChoice),
        birthDate: form.birthDate,
        declaredLevel: form.declaredLevel,
        weightKg: form.bodyDataConsent ? toNumber(form.weightKg) : null,
        heightCm: form.bodyDataConsent ? toNumber(form.heightCm) : null,
        bodyDataConsent: form.bodyDataConsent,
      });
      // Success: the store flips to "authenticated" and this screen unmounts.
    } catch (e) {
      setError(accountErrorMessage(e, t));
      setSubmitting(false);
    }
  };

  const onSocialError = () => setError(t("auth.socialLoginError"));

  const stepTitles = [
    { title: t("auth.registerStep1Title"), description: t("auth.registerStep1Description") },
    { title: t("auth.registerStep2Title"), description: t("auth.registerStep2Description") },
    { title: t("auth.registerStep3Title"), description: t("auth.registerStep3Description") },
    { title: t("auth.registerStep4Title"), description: t("auth.registerStep4Description") },
    { title: t("auth.registerStep5Title"), description: t("auth.registerStep5Description") },
    { title: t("auth.registerStepAccountTitle"), description: t("auth.registerStepAccountDescription") },
  ][step];

  const primaryDisabled =
    (step === 0 && !canContinueStep0) || (step === 1 && !canContinueStep1) || (step === 2 && !canContinueStep2);

  const socialPill = (icon: "logo-apple" | "logo-google", label: string, onPress: () => void, testID?: string) => (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={submitting}
      style={({ pressed }) => [
        styles.socialPill,
        { backgroundColor: tokens.accent },
        (pressed || submitting) && { opacity: 0.7 },
      ]}>
      <Ionicons name={icon} size={19} color={tokens.onAccent} />
      <Text numberOfLines={1} style={[styles.socialPillLabel, { color: tokens.onAccent }]}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled">
        <View style={{ width: "100%", gap: spacing.xl }}>
          <RegisterStepHeader
            showBack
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
                  <Text style={{ color: "#23845b", fontSize: 12 }}>{t("auth.usernameAvailable")}</Text>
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
                <View style={{ width: "100%", gap: spacing.sm }}>
                  <AuthChoiceRow
                    icon="female-outline"
                    label={t("auth.sexFemale")}
                    selected={form.sexChoice === "FEMALE"}
                    onPress={() => setForm((c) => ({ ...c, sexChoice: "FEMALE" }))}
                  />
                  <AuthChoiceRow
                    icon="male-outline"
                    label={t("auth.sexMale")}
                    selected={form.sexChoice === "MALE"}
                    onPress={() => setForm((c) => ({ ...c, sexChoice: "MALE" }))}
                  />
                  <AuthChoiceRow
                    label={t("auth.sexOther")}
                    selected={form.sexChoice === "OTHER"}
                    onPress={() => setForm((c) => ({ ...c, sexChoice: "OTHER" }))}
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
                  <Text style={{ color: tokens.textSecondary, fontSize: 16 }}>●</Text>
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
                      unit="kg"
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
                      unit="cm"
                    />
                  </View>
                </View>
                <View style={[styles.tipCard, { backgroundColor: tokens.surface }]}>
                  <Text style={{ color: tokens.textSecondary, fontSize: 11, fontWeight: "800", letterSpacing: 0.88 }}>
                    {t("auth.registerStep4TipLabel")}
                  </Text>
                  <Text style={{ color: tokens.textPrimary, fontSize: 13, lineHeight: 18 }}>{t("auth.registerStep4Tip")}</Text>
                </View>
                {/* Explicit BODY_DATA consent (KAN-106). Off by default: leaving it off still lets the
                    user finish signing up, the measurements are simply not sent. */}
                <View style={[styles.tipCard, styles.consentRow, { backgroundColor: tokens.surface }]}>
                  <Text style={{ flex: 1, color: tokens.textPrimary, fontSize: 14, fontWeight: "600" }}>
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

            {step === ACCOUNT_STEP && (
              <View style={{ width: "100%", gap: spacing.sm }}>
                {Platform.OS === "ios" && (
                  <AppleSignInButton
                    onCredential={(credential: AppleCredentialInput) => submit({ provider: "apple", credential })}
                    onError={onSocialError}
                    renderButton={(onPress) => socialPill("logo-apple", t("auth.loginWithApple"), onPress, "register-apple")}
                  />
                )}
                <GoogleSignInButton
                  onCredential={(idToken) => submit({ provider: "google", idToken })}
                  onError={onSocialError}
                  renderButton={(onPress) => socialPill("logo-google", t("auth.loginWithGoogle"), onPress, "register-google")}
                  fallback={socialPill("logo-google", t("auth.loginWithGoogle"), () =>
                    showAlert(t("auth.comingSoonTitle"), t("auth.comingSoonMessage")),
                  )}
                />
                {submitting && (
                  <View style={styles.savingRow}>
                    <ActivityIndicator color={tokens.textSecondary} />
                    <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("auth.registerDone")}</Text>
                  </View>
                )}
              </View>
            )}

            {error && <Text style={{ color: tokens.error, fontSize: 13 }}>{error}</Text>}
          </StepSlide>
        </View>

        <View style={{ width: "100%", gap: spacing.lg }}>
          <RegisterStepFooter
            step={step}
            totalSteps={STEP_COUNT}
            primaryLabel={t("auth.continue")}
            onPrimaryPress={goNext}
            primaryDisabled={primaryDisabled}
            hidePrimary={step === ACCOUNT_STEP}
          />
          {step === 0 && (
            <View style={{ flexDirection: "row", justifyContent: "center", gap: 4 }}>
              <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("auth.alreadyHaveAccount")}</Text>
              <Pressable onPress={onSwitchToLogin}>
                <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "700" }}>{t("auth.goToLogin")}</Text>
              </Pressable>
            </View>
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
  socialPill: {
    width: "100%",
    height: 56,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  socialPillLabel: { fontSize: 16, fontWeight: "700", flexShrink: 1 },
  savingRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingTop: spacing.sm },
});
