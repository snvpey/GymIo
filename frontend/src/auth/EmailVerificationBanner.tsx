import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { spacing } from "@/theme/tokens";
import { authService } from "@/services/authService";
import { accountErrorMessage } from "./accountErrors";
import { useAuthStore } from "./useAuthStore";

/**
 * Reminder shown while the e-mail address is not confirmed. The account stays fully usable; the
 * banner can be hidden for the current session and comes back at the next app start.
 */
export function EmailVerificationBanner() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const emailVerified = useAuthStore((state) => state.user?.emailVerified);
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // undefined = user not loaded yet (offline start) or an older backend: show nothing.
  if (emailVerified !== false || dismissed) return null;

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
    <View testID="email-verification-banner" style={[styles.wrapper, { top: insets.top + spacing.xs }]} pointerEvents="box-none">
      <View style={styles.banner}>
        <Ionicons name="mail-unread-outline" size={18} color="#FFFFFF" />
        <View style={styles.textColumn}>
          <Text style={styles.title} numberOfLines={1}>
            {t("account.bannerUnverified")}
          </Text>
          {message ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {message}
            </Text>
          ) : (
            <Pressable onPress={resend} disabled={sending} hitSlop={6}>
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" style={{ alignSelf: "flex-start" }} />
              ) : (
                <Text style={styles.action}>{t("account.bannerResend")}</Text>
              )}
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={() => setDismissed(true)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t("account.bannerDismiss")}>
          <Ionicons name="close" size={18} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: "absolute", left: spacing.md, right: spacing.md, zIndex: 90, elevation: 90 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    backgroundColor: "#1C1C1EF2",
  },
  textColumn: { flex: 1, gap: 2 },
  title: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  subtitle: { color: "rgba(255,255,255,0.8)", fontSize: 12 },
  action: { color: "#FFFFFF", fontSize: 12, fontWeight: "600", textDecorationLine: "underline" },
});
