import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/Button";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Section } from "@/components/Section";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { BodyMapView, WorkoutMuscleVisualization } from "@/components/BodyMap";
import { useBodyGestureLock } from "@/components/body3d/useBodyGestureLock";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { ApiError } from "@/services/apiClient";
import { muscleService } from "@/services/muscleService";
import { socialService } from "@/services/socialService";
import { showAlert } from "@/utils/alert";
import { followActionFor, formatOneRepMax, publicProfileSections } from "./publicProfileFormat";
import { exerciseDisplayName } from "@/i18n/catalogNames";

/**
 * A profile as other users see it (GYM-165). Private: user name and avatar only, until the viewer's
 * follow request is accepted (GYM-166). Public or followed: only the blocks its owner ticked.
 * Weight and measurements are never part of it (the API has no field). Follow, request, unfollow
 * and block from here; a block sends the viewer back, the profile no longer exists for them.
 */
export function PublicProfileScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<{ key: string; name: string; params: { username: string } }>();
  const username = route.params.username;
  const bodyLocked = useBodyGestureLock((state) => state.locked);
  const [view, setView] = useState<BodyMapView>("front");

  const profileQuery = useQuery({
    queryKey: ["public-profile", username],
    queryFn: () => socialService.getProfile(username),
    retry: (count, error) => !(error instanceof ApiError && error.problem.status === 404) && count < 2,
  });
  const profile = profileQuery.data;
  const sections = profile ? publicProfileSections(profile) : null;
  const musclesQuery = useQuery({
    queryKey: ["muscles"],
    queryFn: muscleService.listAll,
    enabled: !!sections?.muscles,
  });
  const workedCodes = useMemo(
    () => profile?.musclesLast30Days?.map((muscle) => muscle.muscleCode) ?? [],
    [profile?.musclesLast30Days],
  );

  const notFound = profileQuery.error instanceof ApiError && profileQuery.error.problem.status === 404;
  const queryClient = useQueryClient();
  const followAction = profile ? followActionFor(profile.relation) : null;

  const refreshSocial = () => {
    queryClient.invalidateQueries({ queryKey: ["public-profile", username] });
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
  const onBlockPress = () => {
    showAlert(t("social.blockTitle"), t("social.blockMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("social.block"), style: "destructive", onPress: () => blockMutation.mutate() },
    ]);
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

      {profile && sections && (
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
                <Button
                  testID="public-profile-block"
                  compact
                  label={t("social.block")}
                  variant="plain"
                  loading={blockMutation.isPending}
                  onPress={onBlockPress}
                />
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
          {profile.contentVisible && !sections.sessions && !sections.records && !sections.muscles && (
            <InlineEmptyState icon="eye-off-outline" message={t("social.nothingShared")} />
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
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  identity: { alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  username: { ...typography.title },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xs },
  followButton: { minWidth: 140 },
  statCard: { borderRadius: 16, padding: spacing.md, alignItems: "center", gap: spacing.xs },
  statValue: { ...typography.keyFigure },
  statLabel: { ...typography.caption },
  empty: { ...typography.callout },
  recordRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  recordName: { flex: 1, ...typography.callout, fontWeight: "600" },
  recordValue: { alignItems: "flex-end" },
  recordKg: { ...typography.headline },
  recordCaption: { ...typography.footnote },
});
