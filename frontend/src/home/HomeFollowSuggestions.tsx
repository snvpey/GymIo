import React, { useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/Button";
import { CardRow } from "@/components/cards/CardRow";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { DemoAccountBadge } from "@/components/DemoAccountBadge";
import { isReducedMotion } from "@/hooks/useReducedMotion";
import { useTheme } from "@/theme/ThemeProvider";
import { rowIconColor } from "@/theme/fixedColors";
import { radius, spacing, typography } from "@/theme/tokens";
import { ProfileSuggestion, socialService } from "@/services/socialService";
import { DISCOVER_KEY } from "@/services/postService";
import { showAlert } from "@/utils/alert";
import { FOLLOW_TARGET } from "./startChecklist";
import { HOME_FEED_KEY } from "./HomeFeedSection";

export const SUGGESTIONS_KEY = ["social", "suggestions"] as const;
const CARD_WIDTH = 168;
const AVATAR_SIZE = 56;
/** How long a followed card takes to fade out (nothing with Réduire les animations). */
const FADE_OUT_MS = 220;

/** GYM-224: the row is offered while the user follows fewer accounts than the « Suis 3 personnes » step asks. */
export function showsSuggestions(following: number | undefined): boolean {
  return following !== undefined && following < FOLLOW_TARGET;
}

/**
 * « Personnes à suivre » on Home (GYM-224): a row of public accounts to follow while the feed is
 * still (almost) empty. A card shows the photo, @user name and the start of the bio, opens the
 * profile, and leaves the row once followed. Hidden when there is nobody to suggest (never an
 * empty row) and once the user follows enough accounts. Following stays the user's own action.
 */
export function HomeFollowSuggestions() {
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());

  const statsQuery = useQuery({ queryKey: ["social", "stats"], queryFn: socialService.getFollowStats });
  const wanted = showsSuggestions(statsQuery.data?.following);
  const suggestionsQuery = useQuery({
    queryKey: SUGGESTIONS_KEY,
    queryFn: () => socialService.getSuggestions(),
    enabled: wanted,
  });
  const profiles = (suggestionsQuery.data ?? []).filter((profile) => !gone.has(profile.username));

  if (!wanted || profiles.length === 0) return null;

  const openInProfileTab = (screen: string, params: Record<string, unknown>) =>
    navigation.navigate("Profile", { screen, params, initial: false });

  const onFollowed = (username: string) => {
    setGone((current) => new Set(current).add(username));
    queryClient.invalidateQueries({ queryKey: ["social", "stats"] });
    queryClient.invalidateQueries({ queryKey: HOME_FEED_KEY });
    // Their posts leave « À découvrir ».
    queryClient.invalidateQueries({ queryKey: DISCOVER_KEY });
  };

  return (
    <CardRow
      testID="home-follow-suggestions"
      title={t("home.suggestionsTitle")}
      description={t("home.suggestionsSubtitle")}
      icon="people"
      iconColor={rowIconColor(2)}
      countLabel={t("home.suggestionsCount", { count: profiles.length })}
      onOpen={() => openInProfileTab("UserSearch", {})}
      data={profiles}
      keyExtractor={(profile) => profile.username}
      renderCard={(profile) => (
        <SuggestionCard
          profile={profile}
          onOpen={() => openInProfileTab("PublicProfile", { username: profile.username })}
          onFollowed={() => onFollowed(profile.username)}
        />
      )}
    />
  );
}

function SuggestionCard({
  profile,
  onOpen,
  onFollowed,
}: {
  profile: ProfileSuggestion;
  onOpen: () => void;
  onFollowed: () => void;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const opacity = useRef(new Animated.Value(1)).current;
  const followMutation = useMutation({
    mutationFn: () => socialService.follow(profile.username),
    onSuccess: () => {
      if (isReducedMotion()) {
        onFollowed();
        return;
      }
      Animated.timing(opacity, { toValue: 0, duration: FADE_OUT_MS, useNativeDriver: true }).start(() => onFollowed());
    },
    onError: () => showAlert(t("social.followError")),
  });

  return (
    <Animated.View style={{ opacity }}>
      <Pressable
        testID={`suggestion-${profile.username}`}
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={[profile.username, profile.demo ? t("social.demoBadge") : null, profile.bio]
          .filter(Boolean)
          .join(", ")}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: tokens.surface, borderColor: tokens.separator },
          pressed && styles.pressed,
        ]}>
        <UserAvatar
          avatarUrl={profile.avatarUrl}
          displayName={profile.username}
          size={AVATAR_SIZE}
          backgroundColor={tokens.surfaceSecondary}
          textColor={tokens.textPrimary}
        />
        <Text style={[styles.username, { color: tokens.textPrimary }]} numberOfLines={1}>
          @{profile.username}
        </Text>
        <DemoAccountBadge demo={profile.demo} testID={`suggestion-demo-badge-${profile.username}`} />
        <View style={styles.bio}>
          {profile.bio ? (
            <Text style={{ color: tokens.textSecondary, ...typography.footnote, textAlign: "center" }} numberOfLines={2}>
              {profile.bio}
            </Text>
          ) : null}
        </View>
        <Button
          testID={`suggestion-follow-${profile.username}`}
          compact
          label={t("social.follow")}
          loading={followMutation.isPending}
          onPress={() => followMutation.mutate()}
          style={styles.follow}
        />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    alignItems: "center",
    gap: spacing.xs,
  },
  username: { ...typography.callout, fontWeight: "600", marginTop: spacing.xs },
  // Two lines kept even without a bio, so every card has the same height.
  bio: { minHeight: 36, justifyContent: "center" },
  follow: { alignSelf: "stretch" },
  pressed: { opacity: 0.7 },
});
