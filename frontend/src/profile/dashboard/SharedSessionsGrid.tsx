import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import type { FeedItem } from "@/services/socialService";
import { formatSessionDuration } from "@/profile/social/publicProfileFormat";

/**
 * Séances tab of a profile (GYM-234): shared sessions as a 3-column grid, like Instagram. A tile
 * shows the end-of-session photo (GYM-208) when there is one, otherwise the workout and its
 * duration (no duration when unknown, never 0).
 */
export function SharedSessionsGrid({ items, onOpen }: { items: FeedItem[]; onOpen: (item: FeedItem) => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  return (
    <View testID="shared-sessions-grid" style={styles.grid}>
      {items.map((item) => {
        const duration = typeof item.durationSeconds === "number" ? formatSessionDuration(item.durationSeconds) : null;
        const label = duration ? `${item.workoutName}, ${duration}` : item.workoutName;
        return (
          <View key={item.sessionId} style={styles.cell}>
            <Pressable
              testID={`shared-session-tile-${item.sessionId}`}
              onPress={() => onOpen(item)}
              accessibilityRole="button"
              accessibilityLabel={t("profileDashboard.sessionTileLabel", { label })}
              style={({ pressed }) => [styles.tile, { backgroundColor: tokens.surface }, pressed && styles.pressed]}>
              {item.photoUrl ? (
                <Image source={{ uri: item.photoUrl }} style={styles.photo} accessibilityIgnoresInvertColors />
              ) : (
                <View style={styles.placeholder}>
                  <Ionicons name="barbell-outline" size={20} color={tokens.textSecondary} />
                  <Text style={{ color: tokens.textPrimary, ...typography.footnote }} numberOfLines={2}>
                    {item.workoutName}
                  </Text>
                  {duration && <Text style={{ color: tokens.textSecondary, ...typography.footnote }}>{duration}</Text>}
                </View>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -2 },
  cell: { width: "33.333%", padding: 2 },
  tile: { aspectRatio: 1, borderRadius: radius.sm, overflow: "hidden" },
  photo: { width: "100%", height: "100%" },
  placeholder: { flex: 1, padding: spacing.sm, gap: 2, justifyContent: "center", alignItems: "center" },
  pressed: { opacity: 0.7 },
});
