import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { AppSwitch } from "@/components/AppSwitch";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Button } from "@/components/Button";
import { DetailText, OriginFrame, SharedLayoutModal, measureOrigin } from "@/components/motion/SharedLayoutModal";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { showAlert } from "@/utils/alert";
import { DEFAULT_PUBLIC_PROFILE_SETTINGS, PublicProfileSettings, socialService } from "@/services/socialService";
import type { PostVisibility } from "@/services/postService";
import { PROFILE_CARD_RADIUS, PROFILE_CARD_SHADOW } from "../profileDesign";

const SETTINGS_KEY = ["public-profile-settings"];

// GYM-231: each switch says in one short sentence what the others see.
const VISIBLE_ITEMS: { key: "showSessions" | "showRecords" | "showMuscles"; labelKey: string; noteKey: string }[] = [
  { key: "showSessions", labelKey: "social.showSessions", noteKey: "social.showSessionsNote" },
  { key: "showRecords", labelKey: "social.showRecords", noteKey: "social.showRecordsNote" },
  { key: "showMuscles", labelKey: "social.showMuscles", noteKey: "social.showMusclesNote" },
];

/**
 * "Profil public" block of Réglages, Confidentialité (GYM-165, GYM-231). Public by default for an
 * account created from 26/12/2026 (the sign-up asks first), accounts created before keep their
 * choice. Like a consent,
 * turning the profile public always shows the explanation first with an explicit button: it never
 * happens from the switch alone. Going back to private is one tap. Each item is ticked separately:
 * it is shown to everyone on a public profile, and only to accepted followers on a private one
 * (GYM-166). Also the entry point to the account search, the followers and requests, and a
 * preview of one's profile.
 */
export const PUBLIC_PROFILE_SETTINGS_KEY = SETTINGS_KEY;

export function PublicProfileCard({ username }: { username: string }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const [origin, setOrigin] = useState<OriginFrame | null>(null);
  const [explainOpen, setExplainOpen] = useState(false);

  const settingsQuery = useQuery({ queryKey: SETTINGS_KEY, queryFn: socialService.getSettings });
  const settings = settingsQuery.data ?? DEFAULT_PUBLIC_PROFILE_SETTINGS;

  const updateMutation = useMutation({
    mutationFn: socialService.updateSettings,
    onSuccess: (saved) => queryClient.setQueryData(SETTINGS_KEY, saved),
    onError: () => showAlert(t("social.saveError")),
  });

  const save = (patch: Partial<PublicProfileSettings>) => updateMutation.mutate({ ...settings, ...patch });
  const saving = updateMutation.isPending;
  const stateLabel = saving
    ? t("common.saving")
    : settings.publicProfile
      ? t("social.publicProfileOn")
      : t("social.publicProfileOff");

  const openExplanation = async () => {
    setOrigin(await measureOrigin(rowRef));
    setExplainOpen(true);
  };

  return (
    <View>
      <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>{t("social.sectionTitle")}</Text>
      <View style={[styles.card, { backgroundColor: tokens.surface }, PROFILE_CARD_SHADOW]}>
        <View ref={rowRef} collapsable={false}>
          <Pressable
            testID="public-profile-row"
            onPress={openExplanation}
            disabled={!settingsQuery.data}
            accessibilityRole="button"
            accessibilityLabel={`${t("social.publicProfile")}, ${stateLabel}`}
            accessibilityHint={t("common.openDetail")}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: tokens.surfaceSecondary }]}>
            <Text style={[styles.rowLabel, { color: tokens.textPrimary }]}>{t("social.publicProfile")}</Text>
            <Text style={[styles.rowState, { color: tokens.textSecondary }]} accessibilityLiveRegion="polite">
              {stateLabel}
            </Text>
            <AppSwitch
              testID="public-profile-switch"
              value={settings.publicProfile}
              disabled={!settingsQuery.data || saving}
              onValueChange={(value) => (value ? openExplanation() : save({ publicProfile: false }))}
              accessibilityLabel={t("social.publicProfile")}
            />
          </Pressable>
        </View>

        {!settings.publicProfile && (
          <Text style={[styles.note, { color: tokens.textSecondary }]}>{t("social.privateNote")}</Text>
        )}

        <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
        <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t("social.visibleItemsTitle")}</Text>
        {VISIBLE_ITEMS.map((item) => (
          <View key={item.key}>
            <View style={styles.row}>
              <Text style={[styles.itemLabel, { color: tokens.textPrimary }]}>{t(item.labelKey)}</Text>
              <AppSwitch
                testID={`public-profile-${item.key}`}
                value={settings[item.key]}
                disabled={!settingsQuery.data || saving}
                onValueChange={(value) => save({ [item.key]: value })}
                accessibilityLabel={`${t(item.labelKey)}, ${t(item.noteKey)}`}
              />
            </View>
            <Text style={[styles.itemNote, { color: tokens.textSecondary }]}>{t(item.noteKey)}</Text>
          </View>
        ))}
        <Text style={[styles.note, { color: tokens.textSecondary }]}>{t("social.neverVisible")}</Text>

        {/* GYM-167: default for sharing a finished session in the followers' feed. */}
        <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
        <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t("social.shareDefaultTitle")}</Text>
        <View style={styles.row}>
          <Text style={[styles.itemLabel, { color: tokens.textPrimary }]}>{t("social.shareDefault")}</Text>
          <AppSwitch
            testID="public-profile-shareSessionsByDefault"
            value={settings.shareSessionsByDefault}
            disabled={!settingsQuery.data || saving}
            onValueChange={(value) => save({ shareSessionsByDefault: value })}
            accessibilityLabel={t("social.shareDefault")}
          />
        </View>
        <Text style={[styles.note, { color: tokens.textSecondary }]}>{t("social.shareDefaultNote")}</Text>

        {/* GYM-231: visibility of a new note or article. Public needs a public profile. */}
        <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
        <Text style={[styles.groupLabel, { color: tokens.textSecondary }]}>{t("social.postVisibilityTitle")}</Text>
        <View testID="public-profile-post-visibility" style={styles.segment}>
          {settings.publicProfile ? (
            <SegmentedControl<PostVisibility>
              options={[
                { value: "PUBLIC", label: t("posts.visibilityPublic") },
                { value: "FOLLOWERS", label: t("posts.visibilityFollowers") },
              ]}
              value={settings.defaultPostVisibility ?? "FOLLOWERS"}
              onChange={(value) => save({ defaultPostVisibility: value })}
            />
          ) : (
            <Text style={{ color: tokens.textSecondary, fontSize: 13 }}>{t("social.postVisibilityPrivate")}</Text>
          )}
        </View>
        <Text style={[styles.note, { color: tokens.textSecondary }]}>{t("social.postVisibilityNote")}</Text>

        <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
        <LinkRow
          testID="public-profile-search"
          icon="search-outline"
          label={t("social.searchAction")}
          onPress={() => navigation.navigate("UserSearch" as never)}
        />
        <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
        <LinkRow
          testID="public-profile-connections"
          icon="people-outline"
          label={t("social.connectionsAction")}
          onPress={() => navigation.navigate("SocialConnections" as never)}
        />
        <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
        <LinkRow
          testID="public-profile-blocked"
          icon="ban-outline"
          label={t("social.blockedAction")}
          onPress={() => (navigation as any).navigate("SocialConnections", { initialTab: "blocked" })}
        />
        <View style={[styles.divider, { backgroundColor: tokens.separator }]} />
        <LinkRow
          testID="public-profile-preview"
          icon="eye-outline"
          label={t("social.previewAction")}
          onPress={() => (navigation as any).navigate("PublicProfile", { username })}
        />
      </View>

      <SharedLayoutModal
        visible={explainOpen}
        origin={origin}
        onClose={() => setExplainOpen(false)}
        title={t("social.publicProfile")}
        footer={
          <Button
            testID="public-profile-confirm"
            label={settings.publicProfile ? t("social.makePrivate") : t("social.makePublic")}
            variant={settings.publicProfile ? "secondary" : "primary"}
            onPress={() => {
              save({ publicProfile: !settings.publicProfile });
              setExplainOpen(false);
            }}
          />
        }>
        <DetailText>{t("social.publicProfileExplanation")}</DetailText>
        <DetailText>{t("social.neverVisible")}</DetailText>
        <DetailText muted>{t("social.privateNote")}</DetailText>
      </SharedLayoutModal>
    </View>
  );
}

function LinkRow({
  testID,
  icon,
  label,
  onPress,
}: {
  testID: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: tokens.surfaceSecondary }]}>
      <Ionicons name={icon} size={18} color={tokens.textSecondary} />
      <Text style={[styles.itemLabel, { color: tokens.textPrimary }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={tokens.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm },
  card: { borderRadius: PROFILE_CARD_RADIUS, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 52, paddingHorizontal: spacing.md },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: "600" },
  rowState: { fontSize: 12, fontWeight: "500" },
  itemLabel: { flex: 1, fontSize: 15 },
  groupLabel: { fontSize: 13, fontWeight: "500", marginTop: spacing.sm, marginHorizontal: spacing.md },
  note: { fontSize: 13, marginHorizontal: spacing.md, marginBottom: spacing.md },
  itemNote: { fontSize: 13, marginHorizontal: spacing.md, marginTop: -spacing.xs, marginBottom: spacing.sm },
  segment: { marginHorizontal: spacing.md, marginVertical: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.md },
});
