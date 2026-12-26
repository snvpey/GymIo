import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Section } from "@/components/Section";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { AchievementIcon } from "@/components/AchievementIcon";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { DemoAccountBadge } from "@/components/DemoAccountBadge";
import { BodyMapView, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { useBodyGestureLock } from "@/components/body3d/useBodyGestureLock";
import { useNetworkStatus } from "@/network/useNetworkStatus";
import { useTheme } from "@/theme/ThemeProvider";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { lightImpact } from "@/components/motion/haptics";
import { radius, spacing, typography } from "@/theme/tokens";
import { ApiError } from "@/services/apiClient";
import { ACHIEVEMENT_CATEGORY_LABEL_KEYS } from "@/services/achievementService";
import { muscleService } from "@/services/muscleService";
import { FEED_PAGE_SIZE, PublicProfile, socialService } from "@/services/socialService";
import { WeeksChart } from "@/performance/progress/ProgressView";
import { showAlert } from "@/utils/alert";
import { formatDecimal } from "@/utils/format";
import { exerciseDisplayName } from "@/i18n/catalogNames";
import { FeedCard } from "./FeedCard";
import { ProfileCounters } from "@/profile/dashboard/ProfileCounters";
import { ProfileIconTabs } from "@/profile/dashboard/ProfileIconTabs";
import { ArticleCard, NoteCard } from "@/profile/posts/PostCards";
import { POSTS_PAGE_SIZE, postService } from "@/services/postService";
import { messageService } from "@/services/messageService";
import {
  ProfileTab,
  evolutionTotals,
  evolutionWeeks,
  followActionFor,
  followCounts,
  formatOneRepMax,
  formatSessionDuration,
  highestBadges,
  profileMenuActions,
  profileTabs,
  publicProfileSections,
} from "./publicProfileFormat";

/** GYM-234: same icon tabs as one's own Profil tab. */
const PROFILE_TAB_ICONS: Record<ProfileTab, React.ComponentProps<typeof Ionicons>["name"]> = {
  posts: "grid-outline",
  activities: "barbell-outline",
  evolution: "stats-chart-outline",
  badges: "ribbon-outline",
};

/**
 * Profile of another account (GYM-210, replaces the GYM-165 screen). Header: photo, name,
 * followers and follows, Suivre, Partager and a « ... » menu (Signaler, Bloquer). Then tabs:
 * Activités (shared sessions), Évolution (12 weeks of sessions and duration, records, muscles)
 * and Badges. A private profile not followed shows only photo, name and Suivre (GYM-166).
 * Weight and measurements are never part of it (the API has no field). GYM-219 adds the Posts tab,
 * first. GYM-221 adds Message next to Suivre when both accounts follow each other. Coins (GYM-215)
 * appear with their own ticket. GYM-234: same counters (séances, abonnés, abonnements) and icon
 * tabs as one's own Profil tab, with Suivre and Message in place of Modifier and Partager.
 */
export function PublicProfileScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<{ key: string; name: string; params: { username: string } }>();
  const username = route.params.username;
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  // GYM-219: no choice yet means the first tab (Posts once the content is visible).
  const [selectedTab, setSelectedTab] = useState<ProfileTab | null>(null);

  const profileQuery = useQuery({
    queryKey: ["public-profile", username],
    queryFn: () => socialService.getProfile(username),
    retry: (count, error) => !(error instanceof ApiError && error.problem.status === 404) && count < 2,
  });
  const profile = profileQuery.data;
  const tabs = profile ? profileTabs(profile) : [];
  const tab = selectedTab && tabs.includes(selectedTab) ? selectedTab : tabs[0];
  const counts = profile ? followCounts(profile) : null;

  const notFound = profileQuery.error instanceof ApiError && profileQuery.error.problem.status === 404;
  const queryClient = useQueryClient();
  const followAction = profile ? followActionFor(profile.relation) : null;
  const menuActions = profile ? profileMenuActions(profile.relation) : [];
  // GYM-221: Message only when the viewer follows this account and is followed back. A blocked
  // account is not found at all, one's own profile and a profile not followed have no button.
  const followersQuery = useQuery({
    queryKey: ["social", "followers"],
    queryFn: socialService.followers,
    enabled: profile?.relation === "FOLLOWING",
  });
  const mutual =
    profile?.relation === "FOLLOWING" &&
    (followersQuery.data ?? []).some((follower) => follower.username.toLowerCase() === username.toLowerCase());

  const refreshSocial = () => {
    queryClient.invalidateQueries({ queryKey: ["public-profile", username] });
    queryClient.invalidateQueries({ queryKey: ["profile-activities", username] });
    queryClient.invalidateQueries({ queryKey: ["social"] });
  };
  const followMutation = useMutation({
    mutationFn: async (): Promise<void> => {
      if (followAction?.action === "follow") {
        await socialService.follow(username);
      } else {
        await socialService.unfollow(username);
      }
    },
    onSuccess: refreshSocial,
    onError: () => showAlert(t("social.followError")),
  });
  const blockMutation = useMutation({
    mutationFn: () => socialService.block(username),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["social"] });
      queryClient.removeQueries({ queryKey: ["public-profile", username] });
      navigation.goBack();
    },
    onError: () => showAlert(t("social.followError")),
  });
  const messageMutation = useMutation({
    mutationFn: () => messageService.open(username),
    onSuccess: (conversation) =>
      (navigation as any).navigate("Profile", {
        screen: "Conversation",
        params: { conversationId: conversation.id, username: conversation.username },
        initial: false,
      }),
    onError: () => showAlert(t("messages.openError")),
  });
  const reportMutation = useMutation({
    mutationFn: () => socialService.reportProfile(username),
    onSuccess: () => showAlert(t("friendProfile.reported")),
    onError: () => showAlert(t("social.followError")),
  });

  const onFollowPress = () => {
    if (followAction?.action === "unfollow") {
      showAlert(t("social.unfollowTitle"), undefined, [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("social.unfollowConfirm"), style: "destructive", onPress: () => followMutation.mutate() },
      ]);
      return;
    }
    followMutation.mutate();
  };
  const confirmBlock = () => {
    showAlert(t("social.blockTitle"), t("social.blockMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("social.block"), style: "destructive", onPress: () => blockMutation.mutate() },
    ]);
  };
  const confirmReport = () => {
    showAlert(t("friendProfile.reportTitle"), t("friendProfile.reportMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("friendProfile.report"), style: "destructive", onPress: () => reportMutation.mutate() },
    ]);
  };
  const openMenu = () => {
    showAlert(t("friendProfile.menuTitle"), undefined, [
      ...menuActions.map((action) =>
        action === "report"
          ? { text: t("friendProfile.report"), onPress: confirmReport }
          : { text: t("social.block"), style: "destructive" as const, onPress: confirmBlock },
      ),
      { text: t("common.cancel"), style: "cancel" as const },
    ]);
  };
  // A private profile shares its name only: the message never carries anything else.
  const shareProfile = () => {
    Share.share({ message: t("friendProfile.shareMessage", { username }) }).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader title={t("social.profileTitle")} onBack={() => navigation.goBack()} />

      {profileQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {profileQuery.isError && (
        <InlineEmptyState
          icon={notFound ? "person-outline" : "cloud-offline-outline"}
          message={notFound ? t("social.notFound") : t("common.loadError")}
          actionLabel={notFound ? undefined : t("common.retry")}
          onAction={notFound ? undefined : () => profileQuery.refetch()}
        />
      )}

      {profile && (
        <ScrollView
          scrollEnabled={!bodyLocked}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
          <View style={styles.identity}>
            <UserAvatar
              avatarUrl={profile.avatarUrl}
              displayName={profile.username}
              size={88}
              backgroundColor={tokens.surfaceSecondary}
              textColor={tokens.textPrimary}
            />
            <Text testID="public-profile-username" style={[styles.username, { color: tokens.textPrimary }]}>
              {profile.username}
            </Text>
            <DemoAccountBadge demo={profile.demo} testID="public-profile-demo-badge" />
            {/* GYM-218: the bio, only sent while the content is visible. */}
            {profile.bio ? (
              <Text testID="public-profile-bio" style={[styles.bio, { color: tokens.textPrimary }]}>
                {profile.bio}
              </Text>
            ) : null}
            {counts && (
              <ProfileCounters
                testID="public-profile-counts"
                counters={[
                  {
                    key: "sessions",
                    testID: "public-profile-sessions",
                    // null: hidden by its owner, never shown as 0.
                    value: profile.completedSessions,
                    label: t("profileDashboard.sessionsWord", { count: profile.completedSessions ?? 0 }),
                    accessibilityLabel: t("profileDashboard.sessionsCount", { count: profile.completedSessions ?? 0 }),
                    onPress: tabs.includes("activities") ? () => setSelectedTab("activities") : undefined,
                  },
                  {
                    key: "followers",
                    testID: "public-profile-followers",
                    value: counts.followers,
                    label: t("profileDashboard.followersWord", { count: counts.followers }),
                    accessibilityLabel: t("myProfile.followers", { count: counts.followers }),
                  },
                  {
                    key: "following",
                    testID: "public-profile-following",
                    value: counts.following,
                    label: t("profileDashboard.followingWord", { count: counts.following }),
                    accessibilityLabel: t("myProfile.following", { count: counts.following }),
                  },
                  {
                    key: "kudos",
                    testID: "public-profile-kudos",
                    // GYM-235: null when hidden by its owner (sessions not shown), and none yet is left out.
                    value: profile.kudosReceived ? profile.kudosReceived : null,
                    label: t("profileDashboard.kudosWord", { count: profile.kudosReceived ?? 0 }),
                    accessibilityLabel: t("profileDashboard.kudosCount", { count: profile.kudosReceived ?? 0 }),
                  },
                  {
                    key: "fonte",
                    testID: "public-profile-fonte",
                    // GYM-215: null while locked or on an older backend, and none yet is left out.
                    value: profile.fonte ? profile.fonte : null,
                    label: t("fonte.word"),
                    accessibilityLabel: t("fonte.total", { count: profile.fonte ?? 0 }),
                  },
                ]}
              />
            )}
            {followAction && (
              <View style={styles.actions}>
                <Button
                  testID="public-profile-follow"
                  compact
                  label={t(followAction.labelKey)}
                  variant={followAction.action === "follow" ? "primary" : "secondary"}
                  loading={followMutation.isPending}
                  onPress={onFollowPress}
                  style={styles.followButton}
                />
                {mutual && (
                  <IconButton
                    testID="public-profile-message"
                    icon="chatbubbles-outline"
                    label={t("friendProfile.message")}
                    onPress={() => messageMutation.mutate()}
                  />
                )}
                {profile.contentVisible && (
                  <IconButton
                    testID="public-profile-share"
                    icon="share-outline"
                    label={t("friendProfile.share")}
                    onPress={shareProfile}
                  />
                )}
                {menuActions.length > 0 && (
                  <IconButton
                    testID="public-profile-menu"
                    icon="ellipsis-horizontal"
                    label={t("friendProfile.menuLabel")}
                    onPress={openMenu}
                  />
                )}
              </View>
            )}
          </View>

          {!profile.contentVisible && (
            <InlineEmptyState
              icon="lock-closed-outline"
              message={
                profile.relation === "REQUESTED"
                  ? t("social.requestPending")
                  : profile.relation === "SELF"
                    ? t("social.privateProfile")
                    : `${t("social.privateProfile")} ${t("social.privateProfileHint")}`
              }
            />
          )}

          {tabs.length > 1 && (
            <ProfileIconTabs
              tabs={tabs.map((value) => ({ value, icon: PROFILE_TAB_ICONS[value], label: t(`friendProfile.tab_${value}`) }))}
              value={tab}
              onChange={setSelectedTab}
            />
          )}

          {tab === "posts" && <PostsTab username={username} />}
          {tab === "activities" && <ActivitiesTab username={username} relation={profile.relation} />}
          {tab === "evolution" && <EvolutionTab profile={profile} />}
          {tab === "badges" && <BadgesTab profile={profile} />}
        </ScrollView>
      )}
    </View>
  );
}

function IconButton({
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
  const reducedMotion = useReducedMotion();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      // GYM-238: answers the touch (dimmed, slightly smaller, light tap).
      onPressIn={lightImpact}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: tokens.surface },
        pressed && { opacity: 0.7, transform: reducedMotion ? [] : [{ scale: 0.94 }] },
      ]}>
      <Ionicons name={icon} size={20} color={tokens.textPrimary} />
    </Pressable>
  );
}

/**
 * GYM-219: the account's notes and articles, most recent first, page by page, with the cards of
 * the home feed. A post opens in the Profil tab's stack, like from the home feed.
 */
function PostsTab({ username }: { username: string }) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { isOffline } = useNetworkStatus();
  const postsQuery = useInfiniteQuery({
    queryKey: ["posts", "author", username, "tab"],
    queryFn: ({ pageParam }) => postService.byAuthor(username, pageParam, POSTS_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.last ? undefined : lastPage.number + 1),
  });
  const posts = postsQuery.data?.pages.flatMap((page) => page.content) ?? [];

  if (postsQuery.isLoading) return <LoadingState message={t("common.loading")} />;
  if (postsQuery.isError && posts.length === 0) {
    return (
      <InlineEmptyState
        icon="cloud-offline-outline"
        message={t("common.loadError")}
        actionLabel={t("common.retry")}
        onAction={() => postsQuery.refetch()}
      />
    );
  }
  if (posts.length === 0) return <InlineEmptyState icon="document-text-outline" message={t("friendProfile.postsEmpty")} />;
  const openPost = (postId: string) =>
    (navigation as any).navigate("Profile", { screen: "PostDetail", params: { postId }, initial: false });
  return (
    <View testID="public-profile-posts" style={styles.tabContent}>
      {posts.map((post) => {
        const Card = post.type === "ARTICLE" ? ArticleCard : NoteCard;
        return <Card key={post.id} post={post} onOpen={() => openPost(post.id)} onOpenProfile={() => undefined} />;
      })}
      {postsQuery.hasNextPage && (
        <Button
          testID="public-profile-posts-more"
          compact
          variant="plain"
          label={t("friendProfile.loadMore")}
          loading={postsQuery.isFetchingNextPage}
          disabled={isOffline}
          onPress={() => postsQuery.fetchNextPage()}
        />
      )}
    </View>
  );
}

/** Shared sessions, page by page. Offline, what is loaded stays visible. */
function ActivitiesTab({ username, relation }: { username: string; relation: PublicProfile["relation"] }) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { isOffline } = useNetworkStatus();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const activitiesQuery = useInfiniteQuery({
    queryKey: ["profile-activities", username],
    queryFn: ({ pageParam }) => socialService.getActivities(username, pageParam, FEED_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.last ? undefined : lastPage.number + 1),
  });
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll, enabled: !!expandedId });
  const items = activitiesQuery.data?.pages.flatMap((page) => page.content) ?? [];

  if (activitiesQuery.isLoading) return <LoadingState message={t("common.loading")} />;
  if (activitiesQuery.isError && items.length === 0) {
    return (
      <InlineEmptyState
        icon="cloud-offline-outline"
        message={t("common.loadError")}
        actionLabel={t("common.retry")}
        onAction={() => activitiesQuery.refetch()}
      />
    );
  }
  if (items.length === 0) {
    const canSee = relation === "FOLLOWING" || relation === "SELF";
    return (
      <InlineEmptyState
        icon="barbell-outline"
        message={canSee ? t("friendProfile.activitiesEmpty") : t("friendProfile.activitiesFollowersOnly")}
      />
    );
  }
  return (
    <View testID="public-profile-activities" style={styles.tabContent}>
      {items.map((item) => (
        <FeedCard
          key={item.sessionId}
          item={item}
          expanded={expandedId === item.sessionId}
          onToggleMuscles={() => setExpandedId((current) => (current === item.sessionId ? null : item.sessionId))}
          onOpenProfile={() => undefined}
          onOpenComments={() => (navigation as any).navigate("SessionComments", { sessionId: item.sessionId })}
          muscles={musclesQuery.data}
        />
      ))}
      {activitiesQuery.hasNextPage && (
        <Button
          testID="public-profile-activities-more"
          compact
          variant="plain"
          label={t("friendProfile.loadMore")}
          loading={activitiesQuery.isFetchingNextPage}
          disabled={isOffline}
          onPress={() => activitiesQuery.fetchNextPage()}
        />
      )}
    </View>
  );
}

/** 12 weeks of sessions and duration (never weight or volume), then records and muscles. */
function EvolutionTab({ profile }: { profile: PublicProfile }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const [view, setView] = useState<BodyMapView>("front");
  const sections = publicProfileSections(profile);
  const musclesQuery = useQuery({ queryKey: ["muscles"], queryFn: muscleService.listAll, enabled: sections.muscles });
  const workedCodes = useMemo(
    () => profile.musclesLast30Days?.map((muscle) => muscle.muscleCode) ?? [],
    [profile.musclesLast30Days],
  );
  const evolution = Array.isArray(profile.evolution) && profile.evolution.length > 0 ? profile.evolution : null;
  const totals = evolution ? evolutionTotals(evolution) : null;

  return (
    <View testID="public-profile-evolution" style={styles.tabContent}>
      {evolution && totals && (
        <View style={[styles.card, { backgroundColor: tokens.surface }]}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{t("friendProfile.evolutionTitle")}</Text>
          <View style={styles.figures}>
            <Figure
              testID="public-profile-evolution-sessions"
              label={t("progress.metricSessions")}
              value={totals.sessions === null ? t("progress.noData") : formatDecimal(totals.sessions)}
            />
            <Figure
              testID="public-profile-evolution-duration"
              label={t("progress.metricDuration")}
              value={totals.durationSeconds === null ? t("progress.noData") : formatSessionDuration(totals.durationSeconds)}
            />
          </View>
          <WeeksChart weeks={evolutionWeeks(evolution)} metric="sessions" />
        </View>
      )}

      {sections.sessions && (
        <View style={[styles.statCard, { backgroundColor: tokens.surface }]}>
          <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{profile.completedSessions}</Text>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>{t("social.sessionsLabel")}</Text>
        </View>
      )}

      {sections.records && (
        <Section title={t("social.recordsTitle")}>
          {profile.records!.length === 0 && (
            <Text style={[styles.empty, { color: tokens.textSecondary }]}>{t("social.recordsEmpty")}</Text>
          )}
          {profile.records!.map((record) => (
            <View key={record.exerciseCode} style={styles.recordRow}>
              <Text style={[styles.recordName, { color: tokens.textPrimary }]} numberOfLines={1}>
                {exerciseDisplayName(record.exerciseCode, record.exerciseName)}
              </Text>
              <View style={styles.recordValue}>
                <Text style={[styles.recordKg, { color: tokens.textPrimary }]}>
                  {formatOneRepMax(record.estimatedOneRepMaxKg)}
                </Text>
                <Text style={[styles.recordCaption, { color: tokens.textSecondary }]}>{t("social.recordOneRepMax")}</Text>
              </View>
            </View>
          ))}
        </Section>
      )}

      {sections.muscles && (
        <Section title={t("social.musclesTitle")}>
          {workedCodes.length === 0 && (
            <Text style={[styles.empty, { color: tokens.textSecondary }]}>{t("social.musclesEmpty")}</Text>
          )}
          {workedCodes.length > 0 && musclesQuery.data && (
            <WorkoutMuscleVisualization
              muscles={musclesQuery.data}
              targetedMuscleCodes={workedCodes}
              view={view}
              onViewChange={setView}
              height={280}
            />
          )}
        </Section>
      )}
    </View>
  );
}

function Figure({ testID, label, value }: { testID: string; label: string; value: string }) {
  const { tokens } = useTheme();
  return (
    <View testID={testID} style={styles.figure}>
      <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{label}</Text>
      <Text style={{ color: tokens.textPrimary, ...typography.headline }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** The highest unlocked badge of each category. */
function BadgesTab({ profile }: { profile: PublicProfile }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const badges = highestBadges(profile.badges ?? []);
  if (badges.length === 0) {
    return <InlineEmptyState icon="ribbon-outline" message={t("friendProfile.badgesEmpty")} />;
  }
  return (
    <View testID="public-profile-badges" style={[styles.card, { backgroundColor: tokens.surface }]}>
      {badges.map((badge) => (
        <View key={badge.code} testID={`public-profile-badge-${badge.category}`} style={styles.badgeRow}>
          <AchievementIcon category={badge.category} tier={badge.tier} unlocked size={36} />
          <View style={styles.badgeText}>
            <Text style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600" }}>
              {t(ACHIEVEMENT_CATEGORY_LABEL_KEYS[badge.category])}
            </Text>
            <Text style={{ color: tokens.textSecondary, ...typography.footnote }}>
              {t(`achievements.tier${badge.tier}`)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  identity: { alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  username: { ...typography.title },
  bio: { ...typography.callout, textAlign: "center" },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xs },
  followButton: { minWidth: 140 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  tabContent: { gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
  cardTitle: { ...typography.headline },
  figures: { flexDirection: "row", gap: spacing.md },
  figure: { flex: 1, gap: 2 },
  statCard: { borderRadius: radius.lg, padding: spacing.md, alignItems: "center", gap: spacing.xs },
  statValue: { ...typography.keyFigure },
  statLabel: { ...typography.caption },
  empty: { ...typography.callout },
  recordRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  recordName: { flex: 1, ...typography.callout, fontWeight: "600" },
  recordValue: { alignItems: "flex-end" },
  recordKg: { ...typography.headline },
  recordCaption: { ...typography.footnote },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  badgeText: { flex: 1, gap: 2 },
});
