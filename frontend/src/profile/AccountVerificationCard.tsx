import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { Button } from "@/components/Button";
import { authService } from "@/services/authService";
import { accountErrorMessage } from "@/auth/accountErrors";
import { useAuthStore } from "@/auth/useAuthStore";

type PhoneStep = "idle" | "editing" | "code";

function StatusChip({ ok, label }: { ok: boolean; label: string }) {
  const { tokens } = useTheme();
  const color = ok ? tokens.positive : tokens.warning;
  return (
    <View style={[styles.chip, { backgroundColor: `${color}22` }]}>
      <Ionicons name={ok ? "checkmark-circle" : "alert-circle"} size={13} color={color} />
      <Text style={{ color, fontSize: 12, fontWeight: "700" }}>{label}</Text>
    </View>
  );
}

/**
 * E-mail confirmation status (with "renvoyer le lien") and the optional phone check by SMS code,
 * inside the "Connexion et sécurité" card of the Compte screen.
 */
export function AccountVerificationRows({ email }: { email: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const user = useAuthStore((state) => state.user);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const setUser = useAuthStore((state) => state.setUser);

  const [emailMessage, setEmailMessage] = useState<string | null>(null);
  const [emailSending, setEmailSending] = useState(false);

  const [phoneStep, setPhoneStep] = useState<PhoneStep>("idle");
  const [phoneInput, setPhoneInput] = useState("");
  const [code, setCode] = useState("");
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneMessage, setPhoneMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const emailVerified = user?.emailVerified === true;
  const phoneNumber = user?.phoneNumber ?? null;
  const phoneVerified = user?.phoneVerified === true;

  const resendEmail = async () => {
    setEmailSending(true);
    try {
      await authService.resendEmailVerification();
      setEmailMessage(t("account.linkSent"));
    } catch (e) {
      setEmailMessage(accountErrorMessage(e, t));
    } finally {
      setEmailSending(false);
    }
  };

  const sendCode = async (number?: string) => {
    setPhoneBusy(true);
    setPhoneMessage(null);
    try {
      await authService.sendPhoneCode(number);
      setPhoneStep("code");
      setCode("");
      await refreshUser();
      setPhoneMessage({ text: t("account.phoneCodeSentTo", { phone: number ?? phoneNumber ?? "" }), error: false });
    } catch (e) {
      setPhoneMessage({ text: accountErrorMessage(e, t), error: true });
    } finally {
      setPhoneBusy(false);
    }
  };

  const confirmCode = async () => {
    setPhoneBusy(true);
    setPhoneMessage(null);
    try {
      const updated = await authService.verifyPhone(code.trim());
      setUser(updated);
      setPhoneStep("idle");
      setPhoneMessage({ text: t("account.phoneVerifiedToast"), error: false });
    } catch (e) {
      setPhoneMessage({ text: accountErrorMessage(e, t), error: true });
    } finally {
      setPhoneBusy(false);
    }
  };

  const inputStyle = [styles.input, { borderColor: tokens.separator, color: tokens.textPrimary }];

  return (
    <>
      <View style={styles.row}>
        <View style={[styles.rowIcon, { backgroundColor: tokens.groupedBackground }]}>
          <Ionicons name="mail-outline" size={18} color={tokens.textSecondary} />
        </View>
        <View style={styles.rowTextColumn}>
          <Text style={[styles.rowLabel, { color: tokens.textSecondary }]}>{t("profile.email")}</Text>
          <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }} numberOfLines={1}>
            {email}
          </Text>
        </View>
        {user?.emailVerified !== undefined && (
          <StatusChip
            ok={emailVerified}
            label={emailVerified ? t("account.emailStatusVerified") : t("account.emailStatusUnverified")}
          />
        )}
      </View>
      {user?.emailVerified === false && (
        <View style={styles.subBlock}>
          {emailMessage ? (
            <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{emailMessage}</Text>
          ) : (
            <Pressable onPress={resendEmail} disabled={emailSending} hitSlop={6}>
              <Text style={{ color: tokens.accent, fontSize: 13, fontWeight: "600" }}>
                {emailSending ? "…" : t("account.resendLink")}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={[styles.separator, { backgroundColor: tokens.separator }]} />

      <View style={styles.row} testID="account-phone-row">
        <View style={[styles.rowIcon, { backgroundColor: tokens.groupedBackground }]}>
          <Ionicons name="call-outline" size={18} color={tokens.textSecondary} />
        </View>
        <View style={styles.rowTextColumn}>
          <Text style={[styles.rowLabel, { color: tokens.textSecondary }]}>{t("account.phone")}</Text>
          <Text style={{ color: phoneNumber ? tokens.textPrimary : tokens.textSecondary, fontSize: 15, fontWeight: "600" }}>
            {phoneNumber ?? t("account.phoneNone")}
          </Text>
        </View>
        {phoneNumber && (
          <StatusChip
            ok={phoneVerified}
            label={phoneVerified ? t("account.phoneStatusVerified") : t("account.phoneStatusUnverified")}
          />
        )}
      </View>

      <View style={styles.subBlock}>
        {phoneStep === "idle" && (
          <View style={styles.linkRow}>
            {phoneNumber && !phoneVerified && (
              <Pressable onPress={() => sendCode()} disabled={phoneBusy} hitSlop={6}>
                <Text style={{ color: tokens.accent, fontSize: 13, fontWeight: "600" }}>
                  {phoneBusy ? "…" : t("account.phoneVerify")}
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => {
                setPhoneInput(phoneNumber ?? "+33 ");
                setPhoneMessage(null);
                setPhoneStep("editing");
              }}
              hitSlop={6}>
              <Text style={{ color: tokens.accent, fontSize: 13, fontWeight: "600" }}>
                {phoneNumber ? t("account.phoneChange") : t("account.phoneAdd")}
              </Text>
            </Pressable>
          </View>
        )}

        {phoneStep === "editing" && (
          <View style={styles.form}>
            <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("account.phoneInputLabel")}</Text>
            <TextInput
              testID="account-phone-input"
              style={inputStyle}
              value={phoneInput}
              onChangeText={setPhoneInput}
              placeholder={t("account.phoneInputPlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
            />
            <View style={styles.actions}>
              <Button label={t("common.cancel")} variant="secondary" onPress={() => setPhoneStep("idle")} style={styles.action} />
              <Button
                label={t("account.phoneSendCode")}
                onPress={() => sendCode(phoneInput.trim())}
                disabled={phoneBusy || phoneInput.trim().length < 8}
                loading={phoneBusy}
                style={styles.action}
              />
            </View>
          </View>
        )}

        {phoneStep === "code" && (
          <View style={styles.form}>
            <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>{t("account.phoneCodeLabel")}</Text>
            <TextInput
              testID="account-phone-code"
              style={[inputStyle, styles.codeInput]}
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 10))}
              placeholder={t("account.phoneCodePlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              keyboardType="number-pad"
              autoComplete="sms-otp"
              textContentType="oneTimeCode"
              maxLength={10}
            />
            <View style={styles.actions}>
              <Button
                label={t("account.phoneResendCode")}
                variant="secondary"
                onPress={() => sendCode()}
                disabled={phoneBusy}
                style={styles.action}
              />
              <Button
                label={t("account.phoneConfirm")}
                onPress={confirmCode}
                disabled={phoneBusy || code.length < 4}
                loading={phoneBusy}
                style={styles.action}
              />
            </View>
          </View>
        )}

        {phoneMessage && (
          <Text style={{ color: phoneMessage.error ? tokens.error : tokens.textSecondary, fontSize: 13 }}>
            {phoneMessage.text}
          </Text>
        )}
      </View>
    </>
  );
}

const ROW_ICON_SIZE = 34;

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rowIcon: { width: ROW_ICON_SIZE, height: ROW_ICON_SIZE, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  rowTextColumn: { flex: 1, gap: spacing.xs },
  rowLabel: { fontSize: 13, fontWeight: "600" },
  chip: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill },
  // Lines the sub-block up with the row text, right after the icon and its gap.
  subBlock: { paddingLeft: ROW_ICON_SIZE + spacing.md, paddingTop: spacing.sm, gap: spacing.sm },
  linkRow: { flexDirection: "row", gap: spacing.lg, flexWrap: "wrap" },
  separator: { height: StyleSheet.hairlineWidth, marginVertical: spacing.md },
  form: { gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 15 },
  codeInput: { letterSpacing: 4, fontSize: 17, fontWeight: "600" },
  actions: { flexDirection: "row", gap: spacing.sm },
  action: { flex: 1 },
});
