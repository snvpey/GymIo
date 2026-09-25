import React from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { radius, spacing, typography } from "@/theme/tokens";
import { Card } from "@/components/Card";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { userService } from "@/services/userService";
import { sessionService } from "@/services/sessionService";
import { pickImageFromLibrary } from "@/services/mediaPicker";
import { mediaService } from "@/services/mediaService";
import { profileScreenBackground } from "./profileDesign";

const PROFILE_MENU_ITEMS = [
  { route: "ProfileIdentity", icon: "person-outline" as const, titleKey: "profile.menuIdentity", subtitleKey: "profile.menuIdentitySubtitle" },
  { route: "ProfileMeasurements", icon: "body-outline" as const, titleKey: "profile.menuMeasurements", subtitleKey: "profile.menuMeasurementsSubtitle" },
  { route: "ProfileAppearance", icon: "color-palette-outline" as const, titleKey: "profile.menuAppearance", subtitleKey: "profile.menuAppearanceSubtitle" },
];

const SETTINGS_MENU_ITEMS = [
  { route: "ProfileAccount", icon: "settings-outline" as const, titleKey: "profile.menuAccount", subtitleKey: "profile.menuAccountSubtitle" },
  { route: "ProfilePrivacy", icon: "shield-checkmark-outline" as const, titleKey: "profile.menuPrivacy", subtitleKey: "profile.menuPrivacySubtitle" },
  { route: "ProfileSubscription", icon: "card-outline" as const, titleKey: "profile.menuSubscription", subtitleKey: "profile.menuSubscriptionSubtitle" },
];

const AVATAR_SIZE = 84;

/**
 * This is the Profile TAB's root screen (ProfileNavigator hides its native header just for this
 * one), so it draws its own large-title header like Home/Workouts/Exercises/Performance do,
 * instead of the plain native-stack bar every other Profile* (Identity, Measurements, ...)
 * sub-screen keeps - those are drill-down detail screens, this is a tab root.
 *
 * Layout follows the Figma profile mockup (avatar/name + 3 stat tiles, then "MON PROFIL" /
 * "RÉGLAGES" card groups instead of one flat list) adapted to data the app actually has: the
 * design's placeholder "pas/j" tile has no real backend source (Apple Health needs a native
 * module Expo Go can't load - see the inert tile below), so it doubles as the "link Apple
 * Health" entry point instead of showing a fake number.
 */
export function ProfileHomeScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const sessionsCountQuery = useQuery({
    queryKey: ["profile", "lifetimeSessionsCount"],
    queryFn: sessionService.getLifetimeSessionsCount,
  });
  const streakQuery = useQuery({ queryKey: ["profile", "streak"], queryFn: sessionService.getStreak });

  const [avatarError, setAvatarError] = React.useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = React.useState(false);

  const updateAvatarMutation = useMutation({
    mutationFn: (avatarUrl: string | null) => userService.updateAvatar(avatarUrl),
    onSuccess: (updated) => queryClient.setQueryData(["profile"], updated),
  });

  const handlePickAvatar = async () => {
    const picked = await pickImageFromLibrary();
    if (!picked) return;
    setAvatarError(null);
    setAvatarUploading(true);
    try {
      const url = await mediaService.upload(picked);
      await updateAvatarMutation.mutateAsync(url);
    } catch {
      setAvatarError(t("profile.avatarUploadError"));
    } finally {
      setAvatarUploading(false);
    }
  };

  const avatarUrl = profileQuery.data?.avatarUrl ?? null;

  const background = profileScreenBackground(mode, tokens.groupedBackground);

  return (
    <ScrollView
      style={{ backgroundColor: background }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE }]}>
      <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("tabs.profile")}</Text>

      <FadeSlideIn index={0}>
        <View style={styles.identityRow}>
          <Pressable onPress={handlePickAvatar} disabled={avatarUploading} style={styles.avatarWrap}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder, { backgroundColor: tokens.surfaceSecondary }]}>
                <Ionicons name="person" size={36} color={tokens.textTertiary} />
              </View>
            )}
            <View style={[styles.avatarBadge, { backgroundColor: tokens.accent, borderColor: tokens.groupedBackground }]}>
              <Ionicons name="camera" size={13} color={tokens.onAccent} />
            </View>
          </Pressable>
          <View style={styles.identityTextColumn}>
            {profileQuery.data && (
              <Text style={{ color: tokens.textPrimary, ...typography.title }} numberOfLines={1}>
                {profileQuery.data.displayName}
              </Text>
            )}
            {profileQuery.data && (
              <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
                {profileQuery.data.email}
              </Text>
            )}
          </View>
        </View>
        {avatarError && <Text style={{ color: tokens.error, ...typography.caption, marginTop: spacing.xs }}>{avatarError}</Text>}
      </FadeSlideIn>

      <FadeSlideIn index={1}>
        <View style={styles.statsRow}>
          <View style={[styles.statTile, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{sessionsCountQuery.data ?? "—"}</Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("profile.statsSessions")}</Text>
          </View>
          <View style={[styles.statTile, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
            <Text style={{ color: tokens.textPrimary, ...typography.headline }}>
              {streakQuery.data?.currentStreakDays ?? "—"}
            </Text>
            <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("profile.statsStreak")}</Text>
          </View>
          {/* UI only - Apple Health needs a native HealthKit module that Expo Go cannot load, so
              this tile is an inert entry point rather than a fake step count (implémenté plus tard,
              même convention que les boutons Apple/Google sur l'écran de connexion). */}
          <Pressable style={[styles.statTile, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
            <Ionicons name="walk-outline" size={20} color={tokens.textPrimary} />
            <Text style={{ color: tokens.textSecondary, ...typography.caption, textAlign: "center" }}>
              {t("profile.statsHealthLink")}
            </Text>
          </Pressable>
        </View>
      </FadeSlideIn>

      <FadeSlideIn index={2}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.sectionMyProfile")}</Text>
        {PROFILE_MENU_ITEMS.map((item) => (
          <Card key={item.route} onPress={() => navigation.navigate(item.route as never)}>
            <View style={styles.row}>
              <Ionicons name={item.icon} size={26} color={tokens.accent} />
              <View style={styles.textColumn}>
                <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t(item.titleKey)}</Text>
                <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t(item.subtitleKey)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={tokens.textTertiary} />
            </View>
          </Card>
        ))}
      </FadeSlideIn>

      <FadeSlideIn index={3}>
        <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("profile.sectionSettings")}</Text>
        {SETTINGS_MENU_ITEMS.map((item) => (
          <Card key={item.route} onPress={() => navigation.navigate(item.route as never)}>
            <View style={styles.row}>
              <Ionicons name={item.icon} size={26} color={tokens.accent} />
              <View style={styles.textColumn}>
                <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{t(item.titleKey)}</Text>
                <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t(item.subtitleKey)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={tokens.textTertiary} />
            </View>
          </Card>
        ))}
      </FadeSlideIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg },
  title: { ...typography.largeTitle, marginBottom: spacing.lg },
  identityRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.lg },
  avatarWrap: { width: AVATAR_SIZE, height: AVATAR_SIZE },
  avatar: { width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2 },
  avatarPlaceholder: { alignItems: "center", justifyContent: "center" },
  avatarBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  identityTextColumn: { flex: 1, gap: 2 },
  statsRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.lg },
  statTile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  sectionLabel: {
    fontSize: typography.caption.fontSize,
    fontWeight: "600",
    textTransform: "uppercase",
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  textColumn: { flex: 1, gap: 2 },
});
