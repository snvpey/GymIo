import React, { useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { APPLE_HEALTH_PINK } from "@/theme/fixedColors";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { OpenStackPage, StackPanel, StackPanelPage } from "@/components/motion/StackPanel";
import { ThemeSwitch } from "@/components/motion/ThemeSwitch";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { isHealthKitPlatform } from "@/services/healthKitService";
import { userService } from "@/services/userService";
import { buildLabel, readBuildInfo } from "@/utils/buildInfo";
import { AccountSettings } from "../ProfileAccountScreen";
import { AppearanceSettings, THEME_PREFERENCE_LABEL_KEYS } from "../ProfileAppearanceScreen";
import { HealthSettings } from "../ProfileHealthScreen";
import { LanguageSettings } from "../ProfileLanguageScreen";
import { PrivacySettings } from "./PrivacySettings";
import { appLocale } from "@/i18n";
import { findLanguage } from "@/i18n/languages";
import { PROFILE_CARD_RADIUS, profileScreenBackground } from "../profileDesign";

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Réglages (GYM-131 structure, kokonutui stack-panel motion): one grouped list - Compte,
 * Confidentialité (GYM-231, every privacy setting in one place),
 * Apparence (with the light/dark switch inline), Langue (GYM-182), Apple Santé on iOS - where each row drills into
 * its page inside the same panel. Replaces the three separate icons the profile hero used to have.
 * À propos (GYM-192) ends the list: the git branch in dev and preview, the version in production.
 */
export function ProfileSettingsScreen() {
  const { t } = useTranslation();
  const { tokens, mode, preference } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const buildInfo = readBuildInfo();

  const pages: Record<string, StackPanelPage> = {
    account: { title: t("profile.menuAccount"), render: () => <AccountSettings /> },
    privacy: { title: t("profile.menuPrivacy"), render: () => <PrivacySettings /> },
    appearance: { title: t("profile.menuAppearance"), render: () => <AppearanceSettings /> },
    language: { title: t("language.title"), render: () => <LanguageSettings /> },
    ...(isHealthKitPlatform ? { health: { title: t("health.title"), render: () => <HealthSettings /> } } : {}),
  };

  return (
    <View style={{ flex: 1, backgroundColor: profileScreenBackground(mode, tokens.groupedBackground) }}>
      <StackPanel
        rootTitle={t("profile.menuSettings")}
        pages={pages}
        headerTopInset={insets.top}
        onExit={() => navigation.goBack()}
        renderRoot={(open) => (
          <ScrollView contentContainerStyle={[styles.container, { paddingBottom: spacing.xl + FLOATING_TAB_BAR_CLEARANCE }]}>
            {profileQuery.data && (
              <FadeSlideIn index={0}>
                <View style={[styles.identity, { backgroundColor: tokens.surface }]}>
                  <UserAvatar
                    avatarUrl={profileQuery.data.avatarUrl}
                    firstName={profileQuery.data.firstName}
                    lastName={profileQuery.data.lastName}
                    displayName={profileQuery.data.displayName}
                    size={48}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: tokens.textPrimary, fontSize: 17, fontWeight: "600" }} numberOfLines={1}>
                      {profileQuery.data.displayName}
                    </Text>
                    <Text style={{ color: tokens.textSecondary, fontSize: 13 }} numberOfLines={1}>
                      {profileQuery.data.email}
                    </Text>
                  </View>
                </View>
              </FadeSlideIn>
            )}

            <FadeSlideIn index={1}>
              <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t("profile.settingsGroupAccount")}</Text>
              <View style={[styles.group, { backgroundColor: tokens.surface }]}>
                <SettingsRow
                  icon="person-circle-outline"
                  color={tokens.categorical[SETTINGS_TILE_COLOR_INDEX.account]}
                  label={t("profile.menuAccount")}
                  value={profileQuery.data?.email}
                  pageKey="account"
                  open={open}
                />
                <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
                {/* GYM-231: the one entry for every privacy setting of the account. */}
                <SettingsRow
                  icon="lock-closed-outline"
                  color={tokens.categorical[SETTINGS_TILE_COLOR_INDEX.privacy]}
                  label={t("profile.menuPrivacy")}
                  pageKey="privacy"
                  open={open}
                />
              </View>
            </FadeSlideIn>

            <FadeSlideIn index={2}>
              <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t("profile.settingsGroupPreferences")}</Text>
              <View style={[styles.group, { backgroundColor: tokens.surface }]}>
                <View style={styles.row}>
                  <RowIcon icon={mode === "dark" ? "moon-outline" : "sunny-outline"} color={tokens.categorical[SETTINGS_TILE_COLOR_INDEX.theme]} />
                  <Text style={[styles.rowLabel, styles.grow, { color: tokens.textPrimary }]}>{t("profile.appearanceDarkToggle")}</Text>
                  <ThemeSwitch />
                </View>
                <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
                <SettingsRow
                  icon="color-palette-outline"
                  color={tokens.categorical[SETTINGS_TILE_COLOR_INDEX.appearance]}
                  label={t("profile.menuAppearance")}
                  value={t(THEME_PREFERENCE_LABEL_KEYS[preference])}
                  pageKey="appearance"
                  open={open}
                />
                <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
                <SettingsRow
                  icon="language-outline"
                  color={tokens.categorical[SETTINGS_TILE_COLOR_INDEX.language]}
                  label={t("language.title")}
                  value={findLanguage(appLocale())?.nativeName}
                  pageKey="language"
                  open={open}
                />
              </View>
            </FadeSlideIn>

            {isHealthKitPlatform && (
              <FadeSlideIn index={3}>
                <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t("profile.settingsGroupHealth")}</Text>
                <View style={[styles.group, { backgroundColor: tokens.surface }]}>
                  <SettingsRow icon="heart-outline" color={APPLE_HEALTH_PINK} label={t("health.title")} pageKey="health" open={open} />
                </View>
              </FadeSlideIn>
            )}

            <FadeSlideIn index={isHealthKitPlatform ? 4 : 3}>
              <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t("profile.settingsGroupAbout")}</Text>
              <View style={[styles.group, { backgroundColor: tokens.surface }]}>
                <View style={styles.row} accessible accessibilityLabel={`${buildInfo.release ? t("profile.settingsVersion") : t("profile.settingsBranch")} ${buildLabel(buildInfo)}`}>
                  <RowIcon
                    icon={buildInfo.release ? "information-circle-outline" : "git-branch-outline"}
                    color={tokens.categorical[SETTINGS_TILE_COLOR_INDEX.about]}
                  />
                  <Text style={[styles.rowLabel, { color: tokens.textPrimary }]}>
                    {buildInfo.release ? t("profile.settingsVersion") : t("profile.settingsBranch")}
                  </Text>
                  <Text testID="settings-build-label" selectable style={[styles.rowValue, { color: tokens.textSecondary }]} numberOfLines={1}>
                    {buildLabel(buildInfo)}
                  </Text>
                </View>
              </View>
            </FadeSlideIn>
          </ScrollView>
        )}
      />
    </View>
  );
}

/**
 * GYM-239: each settings row gets its own colored tile, like iOS Settings: a categorical color
 * per row, Apple Health's pink for Santé.
 */
export const SETTINGS_TILE_COLOR_INDEX: Record<string, number> = { account: 0, privacy: 2, theme: 1, appearance: 4, language: 3, about: 5 };

function RowIcon({ icon, color }: { icon: IoniconName; color: string }) {
  const { tokens } = useTheme();
  return (
    <View testID={`settings-tile-${icon}`} style={[styles.rowIcon, { backgroundColor: color }]}>
      <Ionicons name={icon} size={18} color={tokens.surface} />
    </View>
  );
}

function SettingsRow({
  icon,
  color,
  label,
  value,
  pageKey,
  open,
}: {
  icon: IoniconName;
  color: string;
  label: string;
  value?: string;
  pageKey: string;
  open: OpenStackPage;
}) {
  const { tokens } = useTheme();
  const labelRef = useRef<React.ComponentRef<typeof Text>>(null);
  return (
    <Pressable
      onPress={() => open(pageKey, labelRef)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: tokens.surfaceSecondary }]}>
      <RowIcon icon={icon} color={color} />
      <Text ref={labelRef} style={[styles.rowLabel, !value && styles.grow, { color: tokens.textPrimary }]} numberOfLines={1}>
        {label}
      </Text>
      {value && (
        <Text style={[styles.rowValue, { color: tokens.textSecondary }]} numberOfLines={1}>
          {value}
        </Text>
      )}
      <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  identity: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: PROFILE_CARD_RADIUS },
  groupLabel: { ...typography.caption, fontWeight: "600", marginBottom: spacing.sm, marginLeft: spacing.xs },
  group: { borderRadius: PROFILE_CARD_RADIUS, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.md },
  rowIcon: { width: 32, height: 32, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  rowLabel: { ...typography.callout, fontWeight: "500", flexShrink: 0 },
  rowValue: { ...typography.callout, flex: 1, textAlign: "right" },
  grow: { flex: 1 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 60 },
});
