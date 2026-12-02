import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { spacing } from "@/theme/tokens";
import { LoadingFallback } from "@/components/LoadingFallback";
import { ProfileSkeleton } from "@/components/ScreenSkeletons";
import { userService } from "@/services/userService";
import { sessionService } from "@/services/sessionService";
import { performanceService } from "@/services/performanceService";
import { pickAvatar } from "@/services/mediaPicker";
import { ApiError } from "@/services/apiClient";
import { Avatar } from "@/components/Avatar";
import { AvatarAction, AvatarActionSheet } from "./AvatarActionSheet";
import { mediaService } from "@/services/mediaService";
import { isHealthKitPlatform } from "@/services/healthKitService";
import { PROFILE_SUMMARY_CARD_BG, PROFILE_SURFACE_ON_DARK, profileScreenBackground } from "./profileDesign";
import { PrivacyTab } from "./tabs/PrivacyTab";
import { MeasurementsTab } from "./tabs/MeasurementsTab";
import { IdentityTab } from "./tabs/IdentityTab";

const AVATAR_SIZE = 92;
// Same limit as the backend (UserService.AVATAR_MAX_BYTES).
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

function avatarErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    const code = error.problem.errorCode;
    if (code === "media.unsupported-type" || code === "user.avatar-unsupported-type") return "profile.avatarUnsupportedType";
    if (code === "user.avatar-too-large" || error.problem.status === 413) return "profile.avatarTooLarge";
  }
  return "profile.avatarUploadError";
}

const LEVEL_LABEL_KEYS: Record<string, string> = {
  BEGINNER: "profile.levelBeginner",
  INTERMEDIATE: "profile.levelIntermediate",
  ADVANCED: "profile.levelAdvanced",
};

type ProfileTabKey = "privacy" | "measurements" | "identity";

const TABS: { key: ProfileTabKey; labelKey: string }[] = [
  { key: "privacy", labelKey: "profile.menuPrivacy" },
  { key: "measurements", labelKey: "profile.menuMeasurements" },
  { key: "identity", labelKey: "profile.menuIdentity" },
];

/**
 * This is the Profile TAB's root screen (ProfileNavigator hides its native header just for this
 * one). It now follows the updated Figma "Profil — Confidentialité/Mensurations/Identité" frame:
 * a single shared Hero (avatar + name + level) and StatsBar sit above a 3-way tab pill switcher
 * that swaps between the tab content components that used to be separate drill-down screens
 * (IdentityTab / MeasurementsTab / PrivacyTab, all under ./tabs) - ProfileAppearance and
 * ProfileAccount stay as their own drill-down screens, reached from the two Hero header icons.
 *
 * The Hero/StatsBar are always drawn dark (PROFILE_SUMMARY_CARD_BG), matching the Figma exactly -
 * this is deliberate, not a theming bug: it's the same "always-dark accent card" treatment
 * MeasurementsTab already uses for its summary card.
 *
 * Two fabricated bits of the Figma mockup are intentionally left out rather than faked:
 * - the "VerifiedBadge" checkmark next to the name (no email/account verification concept
 *   exists in this app)
 * - the "Objectif force · 4 séances / sem" subtitle under the level badge (no goal-tracking
 *   field exists on UserProfile - only the real declared level is shown)
 * The StatsBar's third slot ("pas/j", Apple Health step count) is replaced with a real stat
 * (records personnels), not a fake tile. Apple Santé is reached from a heart icon in the Hero
 * header, iOS only (ProfileHealthScreen reads steps and weight on demand).
 */
export function ProfileHomeScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<{ key: string; name: string; params?: { initialTab?: ProfileTabKey } }>();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ProfileTabKey>(route.params?.initialTab ?? "privacy");

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const sessionsCountQuery = useQuery({
    queryKey: ["profile", "lifetimeSessionsCount"],
    queryFn: sessionService.getLifetimeSessionsCount,
  });
  const streakQuery = useQuery({ queryKey: ["profile", "streak"], queryFn: sessionService.getStreak });
  const recordsCountQuery = useQuery({
    queryKey: ["profile", "recordsCount"],
    queryFn: () => performanceService.getTopRecords(200).then((records) => records.length),
  });

  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  const updateAvatarMutation = useMutation({
    mutationFn: (avatarUrl: string | null) => userService.updateAvatar(avatarUrl),
    onSuccess: (updated) => queryClient.setQueryData(["profile"], updated),
  });

  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);

  // GYM-125: library, camera or removal, with a message the user can act on for each failure.
  const handleAvatarAction = async (action: AvatarAction) => {
    setAvatarSheetVisible(false);
    setAvatarError(null);
    if (action === "remove") {
      setAvatarUploading(true);
      try {
        await updateAvatarMutation.mutateAsync(null);
      } catch {
        setAvatarError(t("profile.avatarRemoveError"));
      } finally {
        setAvatarUploading(false);
      }
      return;
    }

    const picked = await pickAvatar(action);
    if (picked.kind === "cancelled") return;
    if (picked.kind === "denied") {
      setAvatarError(t(action === "camera" ? "profile.avatarCameraDenied" : "profile.avatarLibraryDenied"));
      return;
    }
    if ((picked.media.fileSize ?? 0) > AVATAR_MAX_BYTES) {
      setAvatarError(t("profile.avatarTooLarge"));
      return;
    }
    setAvatarUploading(true);
    try {
      const url = await mediaService.upload(picked.media);
      await updateAvatarMutation.mutateAsync(url);
    } catch (error) {
      setAvatarError(t(avatarErrorKey(error)));
    } finally {
      setAvatarUploading(false);
    }
  };

  const background = profileScreenBackground(mode, tokens.groupedBackground);
  const profile = profileQuery.data;
  const avatarUrl = profile?.avatarUrl ?? null;
  const levelLabelKey = profile?.declaredLevel ? LEVEL_LABEL_KEYS[profile.declaredLevel] : "profile.levelUnspecified";

  if (!profile) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: background }}>
        <View style={{ height: insets.top, backgroundColor: PROFILE_SUMMARY_CARD_BG }} />
        <LoadingFallback
          skeleton={<ProfileSkeleton heroColor={PROFILE_SUMMARY_CARD_BG} heroBlockColor={PROFILE_SURFACE_ON_DARK} />}
          isError={profileQuery.isError}
          onRetry={() => profileQuery.refetch()}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: background }}
      contentContainerStyle={{ paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE }}>
      <View style={[styles.hero, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.heroHeader}>
          <Text style={styles.heroTitle}>{t("tabs.profile")}</Text>
          <View style={styles.heroHeaderActions}>
            {/* Apple Santé is iOS-only (HealthKit), so the entry point is not shown elsewhere. */}
            {isHealthKitPlatform && (
              <Pressable
                accessibilityLabel={t("profile.statsHealthLink")}
                onPress={() => navigation.navigate("ProfileHealth" as never)}
                hitSlop={8}>
                <Ionicons name="heart-outline" size={22} color="#FFFFFF" />
              </Pressable>
            )}
            <Pressable
              accessibilityLabel={t("profile.menuAccount")}
              onPress={() => navigation.navigate("ProfileAccount" as never)}
              hitSlop={8}>
              <Ionicons name="settings-outline" size={22} color="#FFFFFF" />
            </Pressable>
            <Pressable
              accessibilityLabel={t("profile.menuAppearance")}
              onPress={() => navigation.navigate("ProfileAppearance" as never)}
              hitSlop={8}>
              <Ionicons name="color-palette-outline" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        <View style={styles.heroIdentity}>
          <Pressable
            testID="profile-avatar"
            onPress={() => setAvatarSheetVisible(true)}
            disabled={avatarUploading}
            style={styles.avatarRing}
            accessibilityRole="button"
            accessibilityLabel={t("profile.avatarChangeLabel")}>
            <Avatar
              uri={avatarUrl}
              firstName={profile.firstName}
              lastName={profile.lastName}
              displayName={profile.displayName}
              size={AVATAR_SIZE - 8}
              backgroundColor={PROFILE_SURFACE_ON_DARK}
              textColor="#F2F2F2"
            />
            <View style={styles.avatarBadge}>
              <Ionicons name="pencil" size={13} color="#000000" />
            </View>
          </Pressable>
          {avatarError && (
            <Text style={styles.avatarError} accessibilityRole="alert" testID="profile-avatar-error">
              {avatarError}
            </Text>
          )}

          <Text style={styles.heroName} numberOfLines={1}>
            {profile.displayName}
          </Text>
          <View style={styles.levelBadge}>
            <Ionicons name="flash" size={12} color="#000000" />
            <Text style={styles.levelBadgeText}>{t(levelLabelKey)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.statsBar}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{sessionsCountQuery.data ?? "—"}</Text>
          <Text style={styles.statLabel}>{t("profile.statsSessions")}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{streakQuery.data?.currentStreakDays ?? "—"}</Text>
          <Text style={styles.statLabel}>{t("profile.statsStreak")}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{recordsCountQuery.data ?? "—"}</Text>
          <Text style={styles.statLabel}>{t("profile.statsRecords")}</Text>
        </View>
      </View>

      <View style={[styles.corps, { paddingBottom: spacing.xl }]}>
        <View style={[styles.tabsPill, { backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
          {TABS.map((tab) => {
            const isActive = tab.key === activeTab;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tabPillItem, isActive && { backgroundColor: tokens.accent }]}>
                <Text
                  style={[
                    styles.tabPillLabel,
                    { color: isActive ? tokens.onAccent : tokens.textSecondary, fontWeight: isActive ? "600" : "500" },
                  ]}
                  numberOfLines={1}>
                  {t(tab.labelKey)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.tabContent}>
          {activeTab === "privacy" && <PrivacyTab profile={profile} />}
          {activeTab === "measurements" && <MeasurementsTab profile={profile} />}
          {activeTab === "identity" && <IdentityTab profile={profile} />}
        </View>
      </View>
      <AvatarActionSheet
        visible={avatarSheetVisible}
        hasAvatar={!!avatarUrl}
        onSelect={handleAvatarAction}
        onClose={() => setAvatarSheetVisible(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: PROFILE_SUMMARY_CARD_BG, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
  heroHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 40 },
  heroTitle: { color: "#FFFFFF", fontSize: 28, fontWeight: "700" },
  heroHeaderActions: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  heroIdentity: { alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
  avatarRing: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 2,
    borderColor: "#F2F2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#F2F2F2",
    borderWidth: 2,
    borderColor: PROFILE_SUMMARY_CARD_BG,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarError: { color: "#FF453A", fontSize: 12, marginTop: spacing.xs, textAlign: "center", paddingHorizontal: spacing.lg },
  heroName: { color: "#FFFFFF", fontSize: 22, fontWeight: "700", marginTop: spacing.xs },
  levelBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: "#F2F2F2",
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  levelBadgeText: { color: "#000000", fontSize: 12, fontWeight: "600" },
  statsBar: {
    flexDirection: "row",
    backgroundColor: PROFILE_SUMMARY_CARD_BG,
    borderBottomWidth: 1,
    borderBottomColor: "#2C2C2E",
    paddingVertical: spacing.md,
  },
  statItem: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.xs },
  statDivider: { width: 1, height: 36, backgroundColor: "#2C2C2E", alignSelf: "center" },
  statValue: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
  statLabel: { color: "#98989D", fontSize: 12 },
  corps: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  tabsPill: { flexDirection: "row", borderRadius: 12, padding: spacing.xs, gap: spacing.xs, borderWidth: StyleSheet.hairlineWidth },
  tabPillItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: spacing.md, borderRadius: 9 },
  tabPillLabel: { fontSize: 11, textAlign: "center" },
  tabContent: { marginTop: spacing.lg },
});
