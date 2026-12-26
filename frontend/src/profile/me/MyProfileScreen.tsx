import React, { useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/components/FloatingTabBar";
import { Button } from "@/components/Button";
import { SkeletonBlock } from "@/components/Skeleton";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { AvatarPickerSheet } from "@/components/avatar/AvatarPickerSheet";
import { userService } from "@/services/userService";
import { socialService } from "@/services/socialService";
import { FONTE_KEY, fonteService } from "@/services/fonteService";
import { sessionService } from "@/services/sessionService";
import { PUBLIC_PROFILE_SETTINGS_KEY } from "@/profile/social/PublicProfileCard";
import type { ConnectionsTab } from "@/profile/social/SocialConnectionsScreen";
import { MyPostsSection } from "@/profile/posts/MyPostsSection";
import { MyRepostsSection } from "@/profile/posts/MyRepostsSection";
import { REPOSTED_BY_KEY, postService } from "@/services/postService";
import { ThisWeekCard, WEEKLY_PROGRESS_KEY } from "@/performance/progress/ProgressView";
import { ProfileCounters } from "@/profile/dashboard/ProfileCounters";
import { ProfileIconTabs } from "@/profile/dashboard/ProfileIconTabs";
import { SharedSessionsGrid } from "@/profile/dashboard/SharedSessionsGrid";
import { MyProfileTab, myProfileTabs, profileDisplayName } from "@/profile/dashboard/myProfileTabs";
import { followChange } from "./followStats";
import { BioEditorSheet } from "./BioEditorSheet";

const AVATAR_SIZE = 96;
/** Shared sessions shown in the grid before « Tout voir ». */
export const MY_SESSIONS_GRID_SIZE = 30;
/** Past this length the bio is folded to two lines with « plus ». */
const BIO_FOLD_LENGTH = 90;

const TAB_ICONS: Record<MyProfileTab, React.ComponentProps<typeof Ionicons>["name"]> = {
  progress: "stats-chart-outline",
  sessions: "barbell-outline",
  posts: "grid-outline",
  reposts: "repeat-outline",
};

/**
 * Profil tab, laid out like the account dashboards of Strava, Instagram and TikTok (GYM-234,
 * after GYM-214 and GYM-218). Top bar: Créer, Rechercher, Réglages. Header: photo (with a « + »
 * when there is none), name, @user name with a lock when private, folding bio. Counters (séances,
 * abonnés, abonnements, bravos reçus), Modifier and Partager, then tabs with icons: Progrès (this
 * week and 12 weeks), Séances (grid of shared sessions), Posts, Repartages (GYM-235, only when
 * something was reposted). Never weight, measurements nor calories.
 * A counter without data is left out, and a new account sees an invitation instead of a 0.
 */
export function MyProfileScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [selectedTab, setSelectedTab] = useState<MyProfileTab | null>(null);

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const statsQuery = useQuery({ queryKey: ["social", "stats"], queryFn: socialService.getFollowStats });
  const fonteQuery = useQuery({ queryKey: FONTE_KEY, queryFn: fonteService.getMine });
  const settingsQuery = useQuery({ queryKey: PUBLIC_PROFILE_SETTINGS_KEY, queryFn: socialService.getSettings });
  // Same key as the home screen, so finishing a session refreshes both.
  const sessionsCountQuery = useQuery({
    queryKey: ["profile", "lifetimeSessionsCount"],
    queryFn: sessionService.getLifetimeSessionsCount,
  });
  const progressQuery = useQuery({ queryKey: WEEKLY_PROGRESS_KEY, queryFn: () => sessionService.getWeeklyProgress(12) });

  const profile = profileQuery.data;
  const stats = statsQuery.data;
  const username = profile?.displayName ?? "";
  const isPrivate = settingsQuery.data ? !settingsQuery.data.publicProfile : null;

  const activitiesQuery = useQuery({
    // Same key prefix as the Activités tab, so sharing or unsharing refreshes both.
    queryKey: ["profile-activities", username, "grid"],
    queryFn: () => socialService.getActivities(username, 0, MY_SESSIONS_GRID_SIZE),
    enabled: !!username,
  });
  const sharedSessions = activitiesQuery.data?.content ?? [];
  // GYM-235: one post is enough to know whether the Repartages tab has something to show.
  const repostsQuery = useQuery({
    queryKey: [...REPOSTED_BY_KEY, username, "count"],
    queryFn: () => postService.repostedBy(username, 0, 1),
    enabled: !!username,
  });

  const sessionsCount = sessionsCountQuery.data;
  const tabs = myProfileTabs({
    weeks: progressQuery.isError ? [] : progressQuery.data?.weeks,
    sharedSessions: activitiesQuery.isError ? 0 : activitiesQuery.data ? sharedSessions.length : undefined,
    reposts: repostsQuery.data?.totalElements,
  });
  const tab = selectedTab && tabs.includes(selectedTab) ? selectedTab : tabs[0];

  const openConnections = (initialTab: ConnectionsTab) => navigation.navigate("SocialConnections", { initialTab });
  const editProfile = () => navigation.navigate("Settings", { screen: "ProfileHome", params: { initialTab: "identity" } });
  const shareProfile = () => {
    if (!username) return;
    Share.share({ message: t("myProfile.shareMessage", { username }) }).catch(() => undefined);
  };

  const bio = profile?.bio ?? null;
  const bioFoldable = !!bio && (bio.length > BIO_FOLD_LENGTH || bio.split("\n").length > 2);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE },
        ]}>
        <View style={styles.topBar}>
          <TopBarButton
            testID="my-profile-create"
            icon="add"
            label={t("profileDashboard.create")}
            onPress={() => navigation.navigate("PostComposer")}
          />
          <View style={styles.topBarRight}>
            <TopBarButton
              testID="my-profile-search"
              icon="search-outline"
              label={t("myProfile.findAccounts")}
              onPress={() => navigation.navigate("UserSearch")}
            />
            <TopBarButton
              testID="my-profile-settings"
              icon="settings-outline"
              label={t("profileDashboard.settings")}
              onPress={() => navigation.navigate("Settings")}
            />
          </View>
        </View>

        <View style={styles.identity}>
          <Pressable
            testID="my-profile-avatar"
            disabled={!profile}
            onPress={() => setPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={profile && !profile.avatarUrl ? t("myProfile.addPhoto") : t("profile.avatarChangeLabel")}>
            {profile ? (
              <UserAvatar
                avatarUrl={profile.avatarUrl}
                firstName={profile.firstName}
                lastName={profile.lastName}
                displayName={profile.displayName}
                size={AVATAR_SIZE}
                backgroundColor={tokens.surfaceSecondary}
                textColor={tokens.textPrimary}
              />
            ) : (
              <SkeletonBlock style={styles.avatarSkeleton} />
            )}
            {profile && !profile.avatarUrl && (
              <View
                testID="my-profile-add-photo"
                style={[styles.addBadge, { backgroundColor: tokens.accent, borderColor: tokens.groupedBackground }]}>
                <Ionicons name="add" size={18} color={tokens.onAccent} />
              </View>
            )}
          </Pressable>

          {profile ? (
            <>
              <Text testID="my-profile-name" style={[styles.name, { color: tokens.textPrimary }]} numberOfLines={1}>
                {profileDisplayName(profile)}
              </Text>
              <View style={styles.handleRow}>
                {isPrivate === true && <Ionicons name="lock-closed" size={13} color={tokens.textSecondary} />}
                <Text testID="my-profile-username" style={{ color: tokens.textSecondary, ...typography.callout }} numberOfLines={1}>
                  @{profile.displayName}
                </Text>
                {isPrivate !== null && (
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                    · {isPrivate ? t("myProfile.privateProfile") : t("myProfile.publicProfile")}
                  </Text>
                )}
              </View>
            </>
          ) : (
            <SkeletonBlock style={styles.nameSkeleton} />
          )}

          {profile &&
            (bio ? (
              <View style={styles.bio}>
                <Text
                  testID="my-profile-bio"
                  style={{ color: tokens.textPrimary, ...typography.callout, textAlign: "center" }}
                  numberOfLines={bioFoldable && !bioExpanded ? 2 : undefined}>
                  {bio}
                </Text>
                <View style={styles.bioActions}>
                  {bioFoldable && (
                    <Button
                      testID="my-profile-bio-more"
                      compact
                      variant="plain"
                      label={bioExpanded ? t("profileDashboard.bioLess") : t("profileDashboard.bioMore")}
                      onPress={() => setBioExpanded((value) => !value)}
                    />
                  )}
                  <Button testID="my-profile-edit-bio" compact variant="plain" label={t("myProfile.editBio")} onPress={() => setBioOpen(true)} />
                </View>
              </View>
            ) : (
              <Button
                testID="my-profile-write-bio"
                compact
                variant="plain"
                label={`+ ${t("myProfile.writeBio")}`}
                onPress={() => setBioOpen(true)}
              />
            ))}
        </View>

        <ProfileCounters
          testID="my-profile-counters"
          counters={[
            {
              key: "sessions",
              testID: "my-profile-sessions",
              // A new account has no session yet: an invitation below instead of a 0.
              value: sessionsCount === 0 ? null : sessionsCount,
              loading: sessionsCountQuery.isLoading,
              label: t("profileDashboard.sessionsWord", { count: sessionsCount ?? 0 }),
              accessibilityLabel: t("profileDashboard.sessionsCount", { count: sessionsCount ?? 0 }),
              onPress: () => navigation.navigate("Performance"),
            },
            followCounter({
              t,
              key: "followers",
              count: stats?.followers,
              change: stats?.followersChange,
              windowDays: stats?.changeWindowDays,
              loading: statsQuery.isLoading,
              wordKey: "profileDashboard.followersWord",
              labelKey: "myProfile.followers",
              changeColors: { up: tokens.positive, down: tokens.error },
              onPress: () => openConnections("followers"),
            }),
            followCounter({
              t,
              key: "following",
              count: stats?.following,
              change: stats?.followingChange,
              windowDays: stats?.changeWindowDays,
              loading: statsQuery.isLoading,
              wordKey: "profileDashboard.followingWord",
              labelKey: "myProfile.following",
              changeColors: { up: tokens.positive, down: tokens.error },
              onPress: () => openConnections("following"),
            }),
            {
              key: "fonte",
              testID: "my-profile-fonte",
              // GYM-215: none earned yet (or unknown): left out, never a 0.
              value: fonteQuery.data?.total ? fonteQuery.data.total : null,
              label: t("fonte.word"),
              accessibilityLabel: t("fonte.total", { count: fonteQuery.data?.total ?? 0 }),
            },
            {
              key: "kudos",
              testID: "my-profile-kudos",
              // GYM-235: absent (older backend) or none received yet: left out, never a 0.
              value: stats?.kudosReceived ? stats.kudosReceived : null,
              label: t("profileDashboard.kudosWord", { count: stats?.kudosReceived ?? 0 }),
              accessibilityLabel: t("profileDashboard.kudosCount", { count: stats?.kudosReceived ?? 0 }),
            },
          ]}
        />

        {sessionsCount === 0 && (
          <Button
            testID="my-profile-first-session"
            compact
            icon="barbell"
            label={t("profileDashboard.firstSession")}
            onPress={() => navigation.navigate("Workouts")}
          />
        )}

        <View style={styles.actions}>
          <Button testID="my-profile-edit" compact variant="secondary" label={t("myProfile.edit")} onPress={editProfile} style={styles.action} />
          <Button
            testID="my-profile-share"
            compact
            variant="secondary"
            label={t("myProfile.share")}
            onPress={shareProfile}
            disabled={!username}
            style={styles.action}
          />
          <Pressable
            testID="my-profile-find"
            onPress={() => navigation.navigate("UserSearch")}
            accessibilityRole="button"
            accessibilityLabel={t("myProfile.findAccounts")}
            style={({ pressed }) => [styles.squareButton, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
            <Ionicons name="person-add-outline" size={18} color={tokens.textPrimary} />
          </Pressable>
        </View>
        <Button
          testID="my-profile-preview"
          compact
          variant="plain"
          label={t("social.previewAction")}
          disabled={!username}
          onPress={() => navigation.navigate("PublicProfile", { username })}
        />

        <ProfileIconTabs
          tabs={tabs.map((value) => ({ value, icon: TAB_ICONS[value], label: t(`profileDashboard.tab_${value}`) }))}
          value={tab}
          onChange={setSelectedTab}
        />

        {tab === "progress" &&
          (progressQuery.data ? (
            <ThisWeekCard weeks={progressQuery.data.weeks} />
          ) : (
            <SkeletonBlock style={styles.tabSkeleton} />
          ))}

        {tab === "sessions" && (
          <View testID="my-profile-sessions-tab" style={styles.tabContent}>
            {activitiesQuery.data ? (
              <SharedSessionsGrid
                items={sharedSessions}
                onOpen={(item) => navigation.navigate("SessionComments", { sessionId: item.sessionId })}
              />
            ) : (
              <SkeletonBlock style={styles.tabSkeleton} />
            )}
            {activitiesQuery.data && !activitiesQuery.data.last && (
              <Button
                testID="my-profile-sessions-all"
                compact
                variant="plain"
                label={t("myProfile.seeAll")}
                onPress={() => navigation.navigate("PublicProfile", { username })}
              />
            )}
          </View>
        )}

        {tab === "posts" && username !== "" && <MyPostsSection username={username} />}

        {tab === "reposts" && username !== "" && <MyRepostsSection username={username} />}
      </ScrollView>

      {profile && <AvatarPickerSheet visible={pickerOpen} onClose={() => setPickerOpen(false)} profile={profile} />}
      {profile && <BioEditorSheet visible={bioOpen} bio={profile.bio ?? null} onClose={() => setBioOpen(false)} />}
    </View>
  );
}

/** Followers or follows counter, with the change over the last days as an arrow (GYM-214). */
function followCounter({
  t,
  key,
  count,
  change,
  windowDays,
  loading,
  wordKey,
  labelKey,
  changeColors,
  onPress,
}: {
  t: (key: string, options?: Record<string, unknown>) => string;
  key: string;
  count: number | undefined;
  change: number | undefined;
  windowDays: number | undefined;
  loading: boolean;
  /** « abonnés » under the number. */
  wordKey: string;
  /** « 12 abonnés », read out. */
  labelKey: string;
  changeColors: { up: string; down: string };
  onPress: () => void;
}) {
  const testID = `my-profile-${key}`;
  const evolution = followChange(change);
  const label = t(labelKey, { count: count ?? 0 });
  const changeLabel = evolution
    ? t(evolution.direction === "up" ? "myProfile.changeUp" : "myProfile.changeDown", { count: evolution.amount, days: windowDays })
    : undefined;
  const color = evolution?.direction === "up" ? changeColors.up : changeColors.down;
  return {
    key,
    testID,
    value: count,
    loading,
    label: t(wordKey, { count: count ?? 0 }),
    accessibilityLabel: changeLabel ? `${label}, ${changeLabel}` : label,
    onPress,
    accessory: evolution ? (
      <View testID={`${testID}-change`} style={styles.change}>
        <Ionicons name={evolution.direction === "up" ? "arrow-up" : "arrow-down"} size={13} color={color} />
        <Text style={{ color, ...typography.caption, fontWeight: "600" }}>{evolution.amount}</Text>
      </View>
    ) : undefined,
  };
}

function TopBarButton({
  testID,
  icon,
  label,
  onPress,
}: {
  testID: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.topBarButton, pressed && styles.pressed]}>
      <Ionicons name={icon} size={24} color={tokens.textPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  topBarButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  identity: { alignItems: "center", gap: spacing.xs },
  addBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { ...typography.title, fontSize: 26, marginTop: spacing.sm },
  handleRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  bio: { alignItems: "center", gap: 0, marginTop: spacing.xs },
  bioActions: { flexDirection: "row", gap: spacing.sm },
  avatarSkeleton: { width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2 },
  nameSkeleton: { width: 160, height: 26, borderRadius: radius.sm, marginTop: spacing.sm },
  change: { flexDirection: "row", alignItems: "center", gap: 1 },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  action: { flex: 1 },
  squareButton: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  tabContent: { gap: spacing.sm },
  tabSkeleton: { height: 180, borderRadius: radius.lg },
  pressed: { opacity: 0.7 },
});
