import React, { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "@/components/ScreenHeader";
import { InlineEmptyState } from "@/components/InlineEmptyState";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { DemoAccountBadge } from "@/components/DemoAccountBadge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { SEARCH_MIN_LENGTH, socialService } from "@/services/socialService";

const DEBOUNCE_MS = 300;

/** Account search by user name (GYM-165). Results show user name and avatar only. */
export function UserSearchScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const enabled = debounced.length >= SEARCH_MIN_LENGTH;
  const resultsQuery = useQuery({
    queryKey: ["profile-search", debounced],
    queryFn: () => socialService.search(debounced),
    enabled,
  });

  return (
    <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
      <ScreenHeader title={t("social.searchTitle")} onBack={() => navigation.goBack()} />
      <View style={[styles.searchBar, { backgroundColor: tokens.surface }]}>
        <Ionicons name="search" size={18} color={tokens.textSecondary} />
        <TextInput
          testID="user-search-input"
          value={query}
          onChangeText={setQuery}
          placeholder={t("social.searchPlaceholder")}
          placeholderTextColor={tokens.textTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          returnKeyType="search"
          style={[styles.input, { color: tokens.textPrimary }]}
          accessibilityLabel={t("social.searchPlaceholder")}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityLabel={t("common.clearSearch")}>
            <Ionicons name="close-circle" size={18} color={tokens.textTertiary} />
          </Pressable>
        )}
      </View>

      {!enabled && <Text style={[styles.hint, { color: tokens.textSecondary }]}>{t("social.searchHint")}</Text>}
      {/* GYM-230: no more global top bar, so the first search shows its own indicator. */}
      {enabled && resultsQuery.isLoading && (
        <ActivityIndicator testID="user-search-loading" style={styles.loading} color={tokens.textSecondary} accessibilityLabel={t("common.loading")} />
      )}
      {enabled && resultsQuery.isError && (
        <InlineEmptyState
          icon="cloud-offline-outline"
          message={t("social.searchError")}
          actionLabel={t("common.retry")}
          onAction={() => resultsQuery.refetch()}
        />
      )}
      {enabled && resultsQuery.data?.length === 0 && (
        <InlineEmptyState icon="person-outline" message={t("social.searchEmpty")} />
      )}

      <FlatList
        data={enabled ? resultsQuery.data ?? [] : []}
        keyExtractor={(item) => item.username}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
        ItemSeparatorComponent={() => <View style={[styles.divider, { backgroundColor: tokens.separator }]} />}
        renderItem={({ item }) => (
          <Pressable
            testID={`user-search-result-${item.username}`}
            onPress={() => (navigation as any).navigate("PublicProfile", { username: item.username })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.result, pressed && { opacity: 0.6 }]}>
            <UserAvatar
              avatarUrl={item.avatarUrl}
              firstName={null}
              lastName={null}
              displayName={item.username}
              size={40}
              backgroundColor={tokens.surfaceSecondary}
              textColor={tokens.textPrimary}
            />
            <Text style={[styles.username, { color: tokens.textPrimary }]} numberOfLines={1}>
              {item.username}
            </Text>
            <DemoAccountBadge demo={item.demo} testID={`user-search-demo-badge-${item.username}`} />
            <Ionicons name="chevron-forward" size={16} color={tokens.textTertiary} />
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xl },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    minHeight: 44,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: spacing.sm },
  hint: { fontSize: 13, marginHorizontal: spacing.lg },
  result: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  username: { flex: 1, fontSize: 16, fontWeight: "600" },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 56 },
});
