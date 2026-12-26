import React, { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/Button";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { LoadingState } from "@/components/LoadingState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SegmentedControl } from "@/components/SegmentedControl";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { DemoAccountBadge } from "@/components/DemoAccountBadge";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { showAlert } from "@/utils/alert";
import { ProfileSummary, socialService } from "@/services/socialService";

export type ConnectionsTab = "requests" | "followers" | "following" | "blocked";

interface RowAction {
  labelKey: string;
  variant: "primary" | "secondary";
  run: (username: string) => Promise<unknown>;
}

/** What each tab lists and the actions on each row (GYM-166). */
export const CONNECTION_TABS: Record<
  ConnectionsTab,
  { labelKey: string; emptyKey: string; load: () => Promise<ProfileSummary[]>; actions: RowAction[] }
> = {
  requests: {
    labelKey: "social.tabRequests",
    emptyKey: "social.requestsEmpty",
    load: socialService.pendingRequests,
    actions: [
      { labelKey: "social.accept", variant: "primary", run: socialService.acceptRequest },
      { labelKey: "social.decline", variant: "secondary", run: socialService.declineRequest },
    ],
  },
  followers: {
    labelKey: "social.tabFollowers",
    emptyKey: "social.followersEmpty",
    load: socialService.followers,
    actions: [{ labelKey: "social.removeFollower", variant: "secondary", run: socialService.removeFollower }],
  },
  following: {
    labelKey: "social.tabFollowing",
    emptyKey: "social.followingEmpty",
    load: socialService.following,
    actions: [{ labelKey: "social.unfollow", variant: "secondary", run: socialService.unfollow }],
  },
  blocked: {
    labelKey: "social.tabBlocked",
    emptyKey: "social.blockedEmpty",
    load: socialService.blocked,
    actions: [{ labelKey: "social.unblock", variant: "secondary", run: socialService.unblock }],
  },
};

const TAB_ORDER: ConnectionsTab[] = ["requests", "followers", "following", "blocked"];

/**
 * Followers, follows, pending requests and blocked accounts of the signed-in user (GYM-166).
 * Requests come first: they are what needs an answer.
 */
export function SocialConnectionsScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  // GYM-214: the Profil tab opens it straight on the followers or the follows.
  const route = useRoute<{ key: string; name: string; params?: { initialTab?: ConnectionsTab } }>();
  const [tab, setTab] = useState<ConnectionsTab>(route.params?.initialTab ?? "requests");
  const config = CONNECTION_TABS[tab];

  const listQuery = useQuery({ queryKey: ["social", tab], queryFn: config.load });
  const actionMutation = useMutation({
    mutationFn: ({ action, username }: { action: RowAction; username: string }) => action.run(username),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["social"] }),
    onError: () => showAlert(t("social.followError")),
  });

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader title={t("social.connectionsTitle")} onBack={() => navigation.goBack()} />
      <View style={styles.tabs}>
        <SegmentedControl
          options={TAB_ORDER.map((key) => ({ value: key, label: t(CONNECTION_TABS[key].labelKey) }))}
          value={tab}
          onChange={setTab}
        />
      </View>

      {listQuery.isLoading && <LoadingState message={t("common.loading")} />}
      {listQuery.isError && (
        <InlineEmptyState
          icon="cloud-offline-outline"
          message={t("common.loadError")}
          actionLabel={t("common.retry")}
          onAction={() => listQuery.refetch()}
        />
      )}
      {listQuery.data?.length === 0 && <InlineEmptyState icon="people-outline" message={t(config.emptyKey)} />}

      <FlatList
        data={listQuery.data ?? []}
        keyExtractor={(item) => item.username}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
        ItemSeparatorComponent={() => <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable
              testID={`connection-${item.username}`}
              accessibilityRole="button"
              disabled={tab === "blocked"}
              onPress={() => (navigation as any).navigate("PublicProfile", { username: item.username })}
              style={styles.identity}>
              <UserAvatar
                avatarUrl={item.avatarUrl}
                displayName={item.username}
                size={40}
                backgroundColor={tokens.surfaceSecondary}
                textColor={tokens.textPrimary}
              />
              <Text style={[styles.username, { color: tokens.textPrimary }]} numberOfLines={1}>
                {item.username}
              </Text>
              <DemoAccountBadge demo={item.demo} testID={`connection-demo-badge-${item.username}`} />
            </Pressable>
            {config.actions.map((action) => (
              <Button
                key={action.labelKey}
                testID={`connection-${item.username}-${action.labelKey}`}
                compact
                label={t(action.labelKey)}
                variant={action.variant}
                disabled={actionMutation.isPending}
                onPress={() => actionMutation.mutate({ action, username: item.username })}
              />
            ))}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  identity: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md },
  username: { flex: 1, fontSize: 16, fontWeight: "600" },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 56 },
});
