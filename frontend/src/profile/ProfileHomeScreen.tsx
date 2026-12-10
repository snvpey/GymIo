import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { radius, spacing } from "@/theme/tokens";
import { LoadingFallback } from "@/components/LoadingFallback";
import { ProfileSkeleton } from "@/components/ScreenSkeletons";
import { SegmentedControl } from "@/components/SegmentedControl";
import { TabSwitchTransition } from "@/components/motion/TabSwitchTransition";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { AvatarPickerSheet } from "@/components/avatar/AvatarPickerSheet";
import { userService } from "@/services/userService";
import { sessionService } from "@/services/sessionService";
import { performanceService } from "@/services/performanceService";
import { PROFILE_SUMMARY_CARD_BG, PROFILE_SURFACE_ON_DARK, profileScreenBackground } from "./profileDesign";
import { PrivacyTab } from "./tabs/PrivacyTab";
import { MeasurementsTab } from "./tabs/MeasurementsTab";
import { IdentityTab } from "./tabs/IdentityTab";

const AVATAR_SIZE = 92;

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
 * Profile tab root: the dark hero (avatar, name, level), the stats bar, then the three tabs
 * (Confidentialité / Mensurations / Identité) on the shared SegmentedControl (GYM-137) with a
 * sliding content transition. Réglages (Compte, Apparence, Apple Santé) sits behind the single
 * gear icon, as one StackPanel screen (GYM-131 structure).
 *
 * The hero and stats bar stay dark in both themes on purpose (same always-dark card as
 * MeasurementsTab's summary). Tapping the avatar opens the avatar picker: generated faces, or a
 * photo from the library / camera, or removal (GYM-125). The stats spin to their value.
 */
export function ProfileHomeScreen() {
  const { t } = useTranslation();
  const { tokens, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<{ key: string; name: string; params?: { initialTab?: ProfileTabKey } }>();
  const [activeTab, setActiveTab] = useState<ProfileTabKey>(route.params?.initialTab ?? "privacy");
  const [pickerOpen, setPickerOpen] = useState(false);

  // Home's first-launch card (GYM-149) can open a given tab even when this screen is mounted.
  useEffect(() => {
    if (route.params?.initialTab) setActiveTab(route.params.initialTab);
  }, [route.params?.initialTab]);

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

  const background = profileScreenBackground(mode, tokens.groupedBackground);
  const profile = profileQuery.data;
  const levelLabelKey = profile?.declaredLevel ? LEVEL_LABEL_KEYS[profile.declaredLevel] : "profile.levelUnspecified";
  const tabIndex = TABS.findIndex((tab) => tab.key === activeTab);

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

  const stats = [
    { value: sessionsCountQuery.data, label: t("profile.statsSessions") },
    { value: streakQuery.data?.currentStreakDays, label: t("profile.statsStreak") },
    { value: recordsCountQuery.data, label: t("profile.statsRecords") },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE }}>
        <View style={[styles.hero, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.heroHeader}>
            <Text style={styles.heroTitle}>{t("tabs.profile")}</Text>
            <Pressable
              testID="profile-settings-button"
              accessibilityLabel={t("profile.menuSettings")}
              accessibilityRole="button"
              onPress={() => navigation.navigate("ProfileSettings" as never)}
              hitSlop={10}
              style={styles.heroIconButton}>
              <Ionicons name="settings-outline" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.heroIdentity}>
            <Pressable
              testID="profile-avatar"
              onPress={() => setPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t("profile.avatarChangeLabel")}
              style={styles.avatarRing}>
              <UserAvatar
                avatarUrl={profile.avatarUrl}
                firstName={profile.firstName}
                lastName={profile.lastName}
                displayName={profile.displayName}
                size={AVATAR_SIZE - 8}
                backgroundColor={PROFILE_SURFACE_ON_DARK}
                textColor="#F2F2F2"
              />
              <View style={styles.avatarBadge}>
                <Ionicons name="camera" size={13} color="#000000" />
              </View>
            </Pressable>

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
          {stats.map((stat, index) => (
            <React.Fragment key={stat.label}>
              {index > 0 && <View style={styles.statDivider} />}
              <View style={styles.statItem}>
                <CountUpNumber value={stat.value} style={styles.statValue} />
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            </React.Fragment>
          ))}
        </View>

        <View style={[styles.corps, { paddingBottom: spacing.xl }]}>
          <SegmentedControl
            options={TABS.map((tab) => ({ value: tab.key, label: t(tab.labelKey) }))}
            value={activeTab}
            onChange={setActiveTab}
          />

          <TabSwitchTransition index={tabIndex} style={styles.tabContent}>
            {activeTab === "privacy" && <PrivacyTab profile={profile} />}
            {activeTab === "measurements" && <MeasurementsTab profile={profile} />}
            {activeTab === "identity" && <IdentityTab profile={profile} />}
          </TabSwitchTransition>
        </View>
      </ScrollView>

      <AvatarPickerSheet visible={pickerOpen} onClose={() => setPickerOpen(false)} profile={profile} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: PROFILE_SUMMARY_CARD_BG, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
  heroHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 44 },
  heroTitle: { color: "#FFFFFF", fontSize: 34, fontWeight: "700" },
  heroIconButton: { width: 44, height: 44, alignItems: "flex-end", justifyContent: "center" },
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
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: "#F2F2F2",
    borderWidth: 2,
    borderColor: PROFILE_SUMMARY_CARD_BG,
    alignItems: "center",
    justifyContent: "center",
  },
  heroName: { color: "#FFFFFF", fontSize: 22, fontWeight: "700", marginTop: spacing.xs },
  levelBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: "#F2F2F2",
    borderRadius: radius.pill,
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
  tabContent: { marginTop: spacing.lg },
});
