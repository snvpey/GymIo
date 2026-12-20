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
import { PUBLIC_PROFILE_SETTINGS_KEY } from "@/profile/social/PublicProfileCard";
import type { ConnectionsTab } from "@/profile/social/SocialConnectionsScreen";
import { followChange } from "./followStats";
import { MyPostsSection } from "@/profile/posts/MyPostsSection";
import { BioEditorSheet } from "./BioEditorSheet";
import { MySharedSessionsSection } from "./MySharedSessionsSection";

const AVATAR_SIZE = 88;

/**
 * Profil tab (GYM-214): the view others have of oneself. Photo, user name, followers and follows
 * with their change over the last 7 days, and buttons that help fill it in (photo, edit, share).
 * GYM-218 adds the bio, then the user's posts and shared sessions under the header.
 * The account settings themselves are in the Réglages tab (GYM-213).
 */
export function MyProfileScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);

  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile });
  const statsQuery = useQuery({ queryKey: ["social", "stats"], queryFn: socialService.getFollowStats });
  const settingsQuery = useQuery({ queryKey: PUBLIC_PROFILE_SETTINGS_KEY, queryFn: socialService.getSettings });

  const profile = profileQuery.data;
  const stats = statsQuery.data;
  const username = profile?.displayName ?? "";

  const openConnections = (initialTab: ConnectionsTab) => navigation.navigate("SocialConnections", { initialTab });
  const editProfile = () => navigation.navigate("Settings", { screen: "ProfileHome", params: { initialTab: "identity" } });
  const shareProfile = () => {
    if (!username) return;
    Share.share({ message: t("myProfile.shareMessage", { username }) }).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE },
        ]}>
        <Text style={{ color: tokens.textPrimary, ...typography.largeTitle }}>{t("tabs.profile")}</Text>

        <View style={[styles.card, { backgroundColor: tokens.surface }]}>
          <View style={styles.identity}>
            <Pressable
              testID="my-profile-avatar"
              disabled={!profile}
              onPress={() => setPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t("profile.avatarChangeLabel")}>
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
            </Pressable>
            <View style={styles.identityText}>
              {profile ? (
                <Text testID="my-profile-username" style={{ color: tokens.textPrimary, ...typography.title }} numberOfLines={1}>
                  {profile.displayName}
                </Text>
              ) : (
                <SkeletonBlock style={styles.nameSkeleton} />
              )}
              {settingsQuery.data && (
                <View style={styles.visibility}>
                  <Ionicons
                    name={settingsQuery.data.publicProfile ? "globe-outline" : "lock-closed-outline"}
                    size={13}
                    color={tokens.textSecondary}
                  />
                  <Text style={{ color: tokens.textSecondary, ...typography.caption }}>
                    {settingsQuery.data.publicProfile ? t("myProfile.publicProfile") : t("myProfile.privateProfile")}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {profile &&
            (profile.bio ? (
              <View style={styles.bio}>
                <Text testID="my-profile-bio" style={{ color: tokens.textPrimary, ...typography.callout }}>
                  {profile.bio}
                </Text>
                <Button
                  testID="my-profile-edit-bio"
                  compact
                  variant="plain"
                  label={t("myProfile.editBio")}
                  onPress={() => setBioOpen(true)}
                  style={styles.bioEdit}
                />
              </View>
            ) : (
              <Button
                testID="my-profile-write-bio"
                compact
                variant="secondary"
                label={t("myProfile.writeBio")}
                onPress={() => setBioOpen(true)}
              />
            ))}

          <View style={[styles.statsRow, { borderTopColor: tokens.separator }]}>
            <FollowStat
              testID="my-profile-followers"
              count={stats?.followers}
              change={stats?.followersChange}
              windowDays={stats?.changeWindowDays}
              labelKey="myProfile.followers"
              titleKey="social.tabFollowers"
              onPress={() => openConnections("followers")}
            />
            <View style={[styles.statDivider, { backgroundColor: tokens.separator }]} />
            <FollowStat
              testID="my-profile-following"
              count={stats?.following}
              change={stats?.followingChange}
              windowDays={stats?.changeWindowDays}
              labelKey="myProfile.following"
              titleKey="social.tabFollowing"
              onPress={() => openConnections("following")}
            />
          </View>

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
          </View>
        </View>

        {username !== "" && <MyPostsSection username={username} />}
        {username !== "" && <MySharedSessionsSection username={username} />}

        <Text style={[styles.sectionTitle, { color: tokens.textSecondary }]}>{t("myProfile.completeTitle")}</Text>
        <View style={[styles.card, styles.prompts, { backgroundColor: tokens.surface }]}>
          {profile && !profile.avatarUrl && (
            <PromptRow testID="my-profile-add-photo" icon="camera-outline" label={t("myProfile.addPhoto")} onPress={() => setPickerOpen(true)} />
          )}
          <PromptRow
            testID="my-profile-find"
            icon="person-add-outline"
            label={t("myProfile.findAccounts")}
            onPress={() => navigation.navigate("UserSearch")}
          />
          <PromptRow
            testID="my-profile-preview"
            icon="eye-outline"
            label={t("social.previewAction")}
            disabled={!username}
            onPress={() => navigation.navigate("PublicProfile", { username })}
          />
        </View>
      </ScrollView>

      {profile && <AvatarPickerSheet visible={pickerOpen} onClose={() => setPickerOpen(false)} profile={profile} />}
      {profile && <BioEditorSheet visible={bioOpen} bio={profile.bio ?? null} onClose={() => setBioOpen(false)} />}
    </View>
  );
}

/** "12 abonnés" with, when it changed, a green up arrow or a red down arrow and the amount. */
function FollowStat({
  testID,
  count,
  change,
  windowDays,
  labelKey,
  titleKey,
  onPress,
}: {
  testID: string;
  count: number | undefined;
  change: number | undefined;
  windowDays: number | undefined;
  /** "{{count}} abonnés", once the count is known. */
  labelKey: string;
  /** "Abonnés", read out while the count is loading (never shown as 0). */
  titleKey: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const evolution = followChange(change);
  const label = count === undefined ? t(titleKey) : t(labelKey, { count });
  const changeColor = evolution?.direction === "up" ? tokens.positive : tokens.error;
  const changeLabel = evolution
    ? t(evolution.direction === "up" ? "myProfile.changeUp" : "myProfile.changeDown", { count: evolution.amount, days: windowDays })
    : undefined;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={changeLabel ? `${label}, ${changeLabel}` : label}
      style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
      {count === undefined ? (
        <SkeletonBlock style={styles.countSkeleton} />
      ) : (
        <View style={styles.countRow}>
          <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{label}</Text>
          {evolution && (
            <View testID={`${testID}-change`} style={styles.change}>
              <Ionicons name={evolution.direction === "up" ? "arrow-up" : "arrow-down"} size={14} color={changeColor} />
              <Text style={{ color: changeColor, ...typography.caption, fontWeight: "600" }}>{evolution.amount}</Text>
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

function PromptRow({
  testID,
  icon,
  label,
  onPress,
  disabled,
}: {
  testID: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.promptRow, pressed && styles.pressed]}>
      <View style={[styles.promptIcon, { backgroundColor: tokens.surfaceSecondary }]}>
        <Ionicons name={icon} size={18} color={tokens.textPrimary} />
      </View>
      <Text style={{ flex: 1, color: tokens.textPrimary, ...typography.body }}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={tokens.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.lg },
  identity: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  identityText: { flex: 1, gap: spacing.xs },
  visibility: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  bio: { gap: spacing.xs },
  bioEdit: { alignSelf: "flex-start" },
  avatarSkeleton: { width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2 },
  nameSkeleton: { width: 140, height: 22, borderRadius: radius.sm },
  statsRow: { flexDirection: "row", alignItems: "stretch", borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  statDivider: { width: StyleSheet.hairlineWidth },
  stat: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  countRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  countSkeleton: { width: 96, height: 20, borderRadius: radius.sm },
  change: { flexDirection: "row", alignItems: "center", gap: 2 },
  actions: { flexDirection: "row", gap: spacing.sm },
  action: { flex: 1 },
  sectionTitle: { ...typography.footnote, textTransform: "uppercase", marginBottom: -spacing.sm, paddingHorizontal: spacing.xs },
  prompts: { paddingVertical: spacing.xs, gap: 0 },
  promptRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52 },
  promptIcon: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7 },
});
