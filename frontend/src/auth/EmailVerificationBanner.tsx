import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { authService } from "@/services/authService";
import { accountErrorMessage } from "./accountErrors";

/**
 * Reminder shown while the e-mail address is not confirmed. The account stays fully usable; the
 * banner can be hidden for the current session and comes back at the next app start.
 * Placed by TopBanners (in the layout flow, above the tabs), which also decides when it shows.
 */
export function EmailVerificationBanner({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const resend = async () => {
    setSending(true);
    try {
      await authService.resendEmailVerification();
      setMessage(t("account.bannerSent"));
    } catch (e) {
      setMessage(accountErrorMessage(e, t));
    } finally {
      setSending(false);
    }
  };

  return (
    <View
      testID="email-verification-banner"
      style={[styles.banner, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
      <View style={[styles.icon, { backgroundColor: tokens.surfaceSecondary }]}>
        <Ionicons name="mail-unread-outline" size={18} color={tokens.textPrimary} />
      </View>
      <View style={styles.textColumn}>
        <Text style={[styles.title, { color: tokens.textPrimary }]} numberOfLines={1}>
          {t("account.bannerUnverified")}
        </Text>
        {message ? (
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]} numberOfLines={2}>
            {message}
          </Text>
        ) : (
          <Pressable
            onPress={resend}
            disabled={sending}
            hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
            accessibilityRole="button"
            style={styles.resend}>
            {sending ? (
              <ActivityIndicator size="small" color={tokens.textSecondary} />
            ) : (
              <Text style={[styles.resendLabel, { color: tokens.textSecondary }]} numberOfLines={1}>
                {t("account.bannerResend")}
              </Text>
            )}
          </Pressable>
        )}
      </View>
      <Pressable
        onPress={onDismiss}
        hitSlop={8}
        style={styles.close}
        accessibilityRole="button"
        accessibilityLabel={t("account.bannerDismiss")}>
        <Ionicons name="close" size={16} color={tokens.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  textColumn: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 13, fontWeight: "600" },
  subtitle: { fontSize: 12 },
  resend: { alignSelf: "flex-start" },
  resendLabel: { fontSize: 12, fontWeight: "600", textDecorationLine: "underline" },
  close: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
});
