import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { APPLE_HEALTH_PINK } from "@/theme/fixedColors";
import { Button } from "@/components/Button";
import { BrandLoader } from "@/splash/BrandLoader";
import { isHealthKitPlatform } from "@/services/healthKitService";
import { loadPermissionsIntroState, requestAllPermissions, skipPermissionsIntro } from "@/permissions/permissionsIntro";

/**
 * GYM-160: between the login (or the onboarding) and the main tabs, once per device. Each
 * permission is explained in one sentence before the system prompts show, as Apple asks.
 */
export function PermissionsIntroGate({ children }: { children: React.ReactNode }) {
  const [done, setDone] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadPermissionsIntroState().then((state) => {
      if (!cancelled) setDone(state.done);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (done === null) return <BrandLoader />;
  if (!done) return <PermissionsIntroScreen onDone={() => setDone(true)} />;
  return <>{children}</>;
}

type PermissionRow = { key: string; icon: React.ComponentProps<typeof Ionicons>["name"] };

export function PermissionsIntroScreen({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  // Apple Santé only exists on iPhone.
  const rows: PermissionRow[] = [
    ...(isHealthKitPlatform ? [{ key: "health", icon: "heart-outline" as const }] : []),
    { key: "photos", icon: "images-outline" },
    { key: "camera", icon: "camera-outline" },
  ];

  const finish = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
      onDone();
    }
  };

  return (
    <View testID="permissions-intro" style={[styles.screen, { backgroundColor: tokens.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
        ]}>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("permissions.title")}</Text>
        <Text style={{ color: tokens.textSecondary, ...typography.body, marginBottom: spacing.lg }}>
          {t("permissions.intro")}
        </Text>
        <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          {rows.map((row, index) => (
            <View
              key={row.key}
              style={[
                styles.row,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.separator },
              ]}>
              {/* GYM-239: colored icon tiles, like in Réglages (Apple Health's pink for Santé). */}
              <View
                testID={`permission-tile-${row.key}`}
                style={[styles.iconTile, { backgroundColor: row.key === "health" ? APPLE_HEALTH_PINK : tokens.categorical[index % tokens.categorical.length] }]}>
                <Ionicons name={row.icon} size={18} color={tokens.surface} />
              </View>
              <View style={styles.rowText}>
                <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t(`permissions.${row.key}Title`)}</Text>
                <Text style={{ color: tokens.textSecondary, ...typography.callout }}>{t(`permissions.${row.key}Why`)}</Text>
              </View>
            </View>
          ))}
        </View>
        <Text style={{ color: tokens.textTertiary, ...typography.caption }}>{t("permissions.refuseHint")}</Text>
      </ScrollView>
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: tokens.surface, borderTopColor: tokens.separator, paddingBottom: insets.bottom + spacing.sm },
        ]}>
        <Button
          testID="permissions-continue"
          label={t("permissions.continue")}
          onPress={() => finish(requestAllPermissions)}
          loading={busy}
          disabled={busy}
        />
        <Button
          testID="permissions-later"
          label={t("permissions.later")}
          variant="plain"
          onPress={() => finish(skipPermissionsIntro)}
          disabled={busy}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl },
  title: { ...typography.largeTitle, marginBottom: spacing.md },
  card: { borderWidth: 1, borderRadius: radius.lg, marginBottom: spacing.md, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, padding: spacing.lg },
  iconTile: { width: 32, height: 32, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, gap: spacing.xs },
  bottomBar: { padding: spacing.lg, borderTopWidth: 1, gap: spacing.sm },
});
