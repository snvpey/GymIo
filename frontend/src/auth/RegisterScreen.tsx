import React, { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { ApiError } from "@/services/apiClient";
import { BODY_DATA_CONSENT_REQUIRED_ERROR } from "@/services/privacyService";
import { authService, ExperienceLevel, RegisterInput } from "@/services/authService";
import { Sex } from "@/services/userService";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { DateInput } from "@/components/DateInput";
import { WheelPicker } from "@/components/WheelPicker";
import { COUNTRY_DIAL_CODES, DEFAULT_COUNTRY_DIAL_CODE } from "@/data/countryDialCodes";
import { useAvailabilityCheck } from "@/hooks/useAvailabilityCheck";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { isValidEmailFormat, isValidPastDate } from "@/utils/validators";
import { useAuthStore } from "./useAuthStore";
import {
  AuthChoiceRow,
  AuthField,
  AuthIntro,
  AuthTextInput,
  AvailabilityIndicator,
  RegisterStepFooter,
  RegisterStepHeader,
} from "./AuthUI";
import { PasswordStrengthMeter } from "./PasswordStrengthMeter";

/**
 * 7-step registration flow — matches Figma "login page" canvas, frames 78:440 (Créons votre
 * compte), 78:473 (Faisons connaissance), 78:520 (Votre date de naissance), 78:551 (Vos
 * mensurations) and 78:589 (Quel est votre niveau ?), plus 2 additional steps the mockup doesn't
 * cover: a dedicated password+confirmation step (registration needs a password - the mockup only
 * shows it folded into step 1 - and a confirmation field avoids silent typos) and a phone-number
 * step (country dial-code + local number).
 *
 * The header's back arrow is shown on every step, including the first - at step 0 it routes to
 * Login (see goBack) rather than only being reachable through the small "Vous avez déjà un
 * compte ?" link kept under step 0's footer as a second, more discoverable path back.
 */

type SexChoice = "FEMALE" | "MALE" | "OTHER" | null;

type FormState = {
  email: string;
  password: string;
  confirmPassword: string;
  displayName: string;
  firstName: string;
  lastName: string;
  sexChoice: SexChoice;
  birthDate: string | null;
  weightKg: string;
  heightCm: string;
  bodyDataConsent: boolean;
  phoneCountryIso2: string;
  phoneLocalNumber: string;
  declaredLevel: ExperienceLevel | null;
};

const INITIAL_FORM: FormState = {
  email: "",
  password: "",
  confirmPassword: "",
  displayName: "",
  firstName: "",
  lastName: "",
  sexChoice: null,
  birthDate: null,
  weightKg: "",
  heightCm: "",
  bodyDataConsent: false,
  phoneCountryIso2: DEFAULT_COUNTRY_DIAL_CODE.iso2,
  phoneLocalNumber: "",
  declaredLevel: null,
};

const STEP_COUNT = 7;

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
  const register = useAuthStore((state) => state.register);

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailures, setSubmitFailures] = useState(0);

  // Format is checked live as the user types (debounced so it doesn't flash red mid-keystroke),
  // instead of only surfacing "invalid email" once the whole 7-step form is submitted.
  const emailTrimmed = form.email.trim();
  const emailHasValidFormat = isValidEmailFormat(emailTrimmed);
  const debouncedEmail = useDebouncedValue(emailTrimmed, 500);
  const showEmailFormatError = debouncedEmail.length > 0 && !isValidEmailFormat(debouncedEmail);

  // item 1: check email/pseudo availability as the user types, not only once the whole form
  // is submitted - the backend already rejects duplicates at submit time, this just surfaces it
  // earlier so the user doesn't fill out 6 more steps first. Only fires once the email actually
  // looks like an email, so a half-typed address never triggers a pointless network call.
  const emailAvailability = useAvailabilityCheck(emailHasValidFormat ? form.email : "", authService.checkEmailAvailability, {
    minLength: 5,
  });
  const displayNameAvailability = useAvailabilityCheck(form.displayName, authService.checkDisplayNameAvailability, {
    minLength: 3,
  });

  // DateInput only ever reports a value once all 8 digits are typed, so there's no mid-typing
  // flicker to debounce here - but it doesn't check the digits form a *real* date (e.g. "31/02"),
  // so that's validated here once a complete value comes back.
  const birthDateInvalid = form.birthDate !== null && !isValidPastDate(form.birthDate);

  const canContinueStep0 =
    form.displayName.trim().length > 0 &&
    emailHasValidFormat &&
    displayNameAvailability !== "taken" &&
    emailAvailability !== "taken";
  const passwordsMismatch = form.confirmPassword.length > 0 && form.confirmPassword !== form.password;
  const canContinueStep1 = form.password.length >= 8 && form.confirmPassword === form.password;
  const canContinueStep2 = form.firstName.trim().length > 0 && form.lastName.trim().length > 0;
  const canContinueStep3 = !birthDateInvalid;
  const selectedCountry = COUNTRY_DIAL_CODES.find((c) => c.iso2 === form.phoneCountryIso2) ?? DEFAULT_COUNTRY_DIAL_CODE;

  const goBack = () => {
    setError(null);
    if (step === 0) {
      onSwitchToLogin();
    } else {
      setStep((s) => s - 1);
    }
  };
  const goNext = () => setStep((s) => Math.min(s + 1, STEP_COUNT - 1));

  const submit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const dial = COUNTRY_DIAL_CODES.find((c) => c.iso2 === form.phoneCountryIso2)?.dial ?? DEFAULT_COUNTRY_DIAL_CODE.dial;
      const phoneNumber = form.phoneLocalNumber.trim() ? `${dial} ${form.phoneLocalNumber.trim()}` : null;
      const input: RegisterInput = {
        email: form.email.trim(),
        password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        displayName: form.displayName.trim(),
        sex: toSex(form.sexChoice),
        birthDate: form.birthDate,
        // Weight + height are health data (KAN-106): only sent with the explicit BODY_DATA consent.
        // Without it the account is still created, the measurements can be added later from the profile.
        weightKg: form.bodyDataConsent ? toNumber(form.weightKg) : null,
        heightCm: form.bodyDataConsent ? toNumber(form.heightCm) : null,
        declaredLevel: form.declaredLevel,
        phoneNumber,
        bodyDataConsent: form.bodyDataConsent,
      };
      await register(input);
    } catch (e) {
      const code = e instanceof ApiError ? e.problem.errorCode : null;
      if (code === "auth.email-already-used") {
        setError(t("auth.errorEmailAlreadyUsed"));
      } else if (code === "auth.username-already-used") {
        setError(t("auth.errorUsernameAlreadyUsed"));
      } else if (code === BODY_DATA_CONSENT_REQUIRED_ERROR) {
        setError(t("auth.errorBodyDataConsentRequired"));
      } else if (code === "validation.failed" && e instanceof ApiError && e.problem.fieldErrors?.length) {
        // Surfaces exactly which field(s) the backend rejected instead of a dead-end generic
        // message - e.g. "email: must be a well-formed email address".
        setError(`${t("auth.errorGeneric")}\n${e.problem.fieldErrors.join("\n")}`);
      } else {
        setError(t("auth.errorGeneric"));
      }
      // Prints a fresh stub on the tear-off ticket so the user can try again.
      setSubmitFailures((count) => count + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const stepTitles = [
    { title: t("auth.registerStep1Title"), description: t("auth.registerStep1Description") },
    { title: t("auth.registerStepPasswordTitle"), description: t("auth.registerStepPasswordDescription") },
    { title: t("auth.registerStep2Title"), description: t("auth.registerStep2Description") },
    { title: t("auth.registerStep3Title"), description: t("auth.registerStep3Description") },
    { title: t("auth.registerStep4Title"), description: t("auth.registerStep4Description") },
    { title: t("auth.registerStepPhoneTitle"), description: t("auth.registerStepPhoneDescription") },
    { title: t("auth.registerStep5Title"), description: t("auth.registerStep5Description") },
  ][step];

  const onPrimaryPress = step === STEP_COUNT - 1 ? submit : goNext;
  const primaryDisabled =
    submitting ||
    (step === 0 && !canContinueStep0) ||
    (step === 1 && !canContinueStep1) ||
    (step === 2 && !canContinueStep2) ||
    (step === 3 && !canContinueStep3);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled">
        <View style={{ width: "100%", gap: spacing.xl }}>
          {/* Back arrow shown on every step now, including the first - it routes to Login
              there (see goBack) instead of only being reachable via the small link under the
              step-1 footer. */}
          <RegisterStepHeader
            showBack
            onBack={goBack}
            stepLabel={t("auth.stepLabel", { current: step + 1, total: STEP_COUNT })}
          />
          <FadeSlideIn key={step} style={{ width: "100%", gap: spacing.xl }}>
            <AuthIntro title={stepTitles.title} description={stepTitles.description} />

            {step === 0 && (
              <View style={{ width: "100%", gap: spacing.lg }}>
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
                <View style={{ gap: spacing.xs, width: "100%" }}>
                  <AuthField
                    label={t("auth.email")}
                    icon="mail-outline"
                    rightAccessory={<AvailabilityIndicator status={emailAvailability} />}>
                    <AuthTextInput
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      value={form.email}
                      onChangeText={(v) => setForm((c) => ({ ...c, email: v }))}
                      placeholder={t("auth.emailPlaceholder")}
                    />
                  </AuthField>
                  {showEmailFormatError && (
                    <Text style={{ color: tokens.error, fontSize: 12 }}>{t("auth.errorEmailInvalidFormat")}</Text>
                  )}
                  {!showEmailFormatError && emailAvailability === "taken" && (
                    <Text style={{ color: tokens.error, fontSize: 12 }}>{t("auth.errorEmailAlreadyUsed")}</Text>
                  )}
                  {!showEmailFormatError && emailAvailability === "available" && (
                    <Text style={{ color: "#23845b", fontSize: 12 }}>{t("auth.emailAvailable")}</Text>
                  )}
                </View>
              </View>
            )}

            {step === 1 && (
              <View style={{ width: "100%", gap: spacing.lg }}>
                <AuthField
                  label={t("auth.password")}
                  icon="lock-closed-outline"
                  rightAccessory={
                    <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                      <Ionicons name={showPassword ? "eye-outline" : "eye-off-outline"} size={19} color={tokens.textSecondary} />
                    </Pressable>
                  }>
                  <AuthTextInput
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    value={form.password}
                    onChangeText={(v) => setForm((c) => ({ ...c, password: v }))}
                    placeholder={t("auth.passwordPlaceholder")}
                  />
                </AuthField>
                <PasswordStrengthMeter password={form.password} />
                <AuthField
                  label={t("auth.confirmPassword")}
                  icon="lock-closed-outline"
                  rightAccessory={
                    <Pressable onPress={() => setShowConfirmPassword((v) => !v)} hitSlop={8}>
                      <Ionicons
                        name={showConfirmPassword ? "eye-outline" : "eye-off-outline"}
                        size={19}
                        color={tokens.textSecondary}
                      />
                    </Pressable>
                  }>
                  <AuthTextInput
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    value={form.confirmPassword}
                    onChangeText={(v) => setForm((c) => ({ ...c, confirmPassword: v }))}
                    placeholder={t("auth.confirmPasswordPlaceholder")}
                  />
                </AuthField>
                {passwordsMismatch && <Text style={{ color: tokens.error, fontSize: 13 }}>{t("auth.errorPasswordMismatch")}</Text>}
              </View>
            )}

            {step === 2 && (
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

            {step === 3 && (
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

            {step === 4 && (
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
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: "600" }}>
                      {t("privacy.bodyDataConsentTitle")}
                    </Text>
                    <Text style={{ color: tokens.textSecondary, fontSize: 12, lineHeight: 17 }}>
                      {t("privacy.bodyDataConsentExplanation")}
                    </Text>
                  </View>
                  <Switch
                    testID="register-body-data-consent"
                    value={form.bodyDataConsent}
                    onValueChange={(v) => setForm((c) => ({ ...c, bodyDataConsent: v }))}
                    trackColor={{ false: tokens.surfaceSecondary, true: tokens.accent }}
                    thumbColor={form.bodyDataConsent ? tokens.onAccent : tokens.surface}
                  />
                </View>
              </View>
            )}

            {step === 5 && (
              <View style={{ width: "100%", gap: spacing.lg }}>
                <View style={{ gap: spacing.sm, width: "100%" }}>
                  <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{t("auth.phoneNumber")}</Text>
                  {/* Country + number on one row (item 4) - a Modal list rather than an inline
                      Picker, since @react-native-picker/picker can't be shrunk to row height on
                      iOS (it's always a full spinning wheel there, mode is Android-only). */}
                  <View style={[styles.phoneRow, { backgroundColor: tokens.surface, borderColor: tokens.surfaceSecondary }]}>
                    <Pressable
                      onPress={() => setCountryPickerOpen(true)}
                      style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                      hitSlop={8}>
                      <Text style={{ fontSize: 18 }}>{selectedCountry.flag}</Text>
                      <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "500" }}>{selectedCountry.dial}</Text>
                      <Ionicons name="chevron-down" size={14} color={tokens.textSecondary} />
                    </Pressable>
                    <View style={[styles.phoneDivider, { backgroundColor: tokens.surfaceSecondary }]} />
                    <AuthTextInput
                      style={{ flex: 1 }}
                      keyboardType="phone-pad"
                      value={form.phoneLocalNumber}
                      onChangeText={(v) => setForm((c) => ({ ...c, phoneLocalNumber: v }))}
                      placeholder={t("auth.phoneNumberPlaceholder")}
                    />
                  </View>
                </View>

                <Modal visible={countryPickerOpen} animationType="slide" transparent onRequestClose={() => setCountryPickerOpen(false)}>
                  <Pressable style={styles.modalBackdrop} onPress={() => setCountryPickerOpen(false)}>
                    <View style={[styles.modalSheet, { backgroundColor: tokens.surface }]}>
                      <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "700", marginBottom: spacing.sm }}>
                        {t("auth.countryCode")}
                      </Text>
                      <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
                        {COUNTRY_DIAL_CODES.map((country) => (
                          <Pressable
                            key={country.iso2}
                            onPress={() => {
                              setForm((c) => ({ ...c, phoneCountryIso2: country.iso2 }));
                              setCountryPickerOpen(false);
                            }}
                            style={styles.countryRow}>
                            <Text style={{ fontSize: 20 }}>{country.flag}</Text>
                            <Text style={{ color: tokens.textPrimary, fontSize: 15, flex: 1 }}>{country.name}</Text>
                            <Text style={{ color: tokens.textSecondary, fontSize: 15 }}>{country.dial}</Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </View>
                  </Pressable>
                </Modal>
              </View>
            )}

            {step === 6 && (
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

            {error && <Text style={{ color: tokens.error, fontSize: 13 }}>{error}</Text>}
          </FadeSlideIn>
        </View>

        <View style={{ width: "100%", gap: spacing.lg }}>
          <RegisterStepFooter
            step={step}
            totalSteps={STEP_COUNT}
            primaryLabel={step === STEP_COUNT - 1 ? t("auth.finish") : t("auth.continue")}
            onPrimaryPress={onPrimaryPress}
            primaryDisabled={primaryDisabled}
            primaryLoading={step === STEP_COUNT - 1 && submitting}
            // Last step: the sign-up is confirmed by tearing off the ticket stub (tap works too).
            tear={
              step === STEP_COUNT - 1
                ? { description: t("auth.registerTearHint"), confirmedLabel: t("auth.registerDone"), resetSignal: submitFailures }
                : undefined
            }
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
    borderRadius: 12,
    width: "100%",
  },
  tipCard: {
    gap: 4,
    padding: 14,
    borderRadius: 12,
    width: "100%",
  },
  consentRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  wheelRow: { flexDirection: "row", gap: spacing.md, width: "100%" },
  wheelColumn: { flex: 1 },
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 52,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    width: "100%",
  },
  phoneDivider: { width: 1, height: "60%" },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.4)" },
  modalSheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: spacing.xl, maxHeight: "70%" },
  countryRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 12 },
});
