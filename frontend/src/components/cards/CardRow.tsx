import React from "react";
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { ON_MEDIA } from "@/theme/fixedColors";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

/** Cards take about 80 % of the screen, so the next one shows on the right (GYM-227). */
export function useBigCardWidth(): number {
  const { width } = useWindowDimensions();
  return Math.round(Math.min(Math.max(width * 0.8, 240), 360));
}

/** Height of a card's visual: a bit more than half of the card. */
export function bigCardMediaHeight(cardWidth: number): number {
  return Math.round(cardWidth * 0.56);
}

/**
 * GYM-227: a group as a horizontal row of big cards. Header with a colored square icon, the title,
 * a chevron that opens the whole group and a short description (2 lines at most). Shared by the
 * Exercises groups and the ready-made workouts, and meant for the Home carousels (GYM-226).
 */
export function CardRow<T>({
  testID,
  title,
  description,
  icon,
  iconColor,
  countLabel,
  onOpen,
  data,
  keyExtractor,
  renderCard,
  initialNumToRender,
  onEndReached,
  footer,
}: {
  testID?: string;
  title: string;
  description?: string | null;
  icon: IconName;
  iconColor: string;
  /** "6 workouts": read by VoiceOver with the title. */
  countLabel: string;
  onOpen: () => void;
  data: readonly T[];
  keyExtractor: (item: T) => string;
  renderCard: (item: T) => React.ReactElement;
  initialNumToRender?: number;
  onEndReached?: () => void;
  footer?: React.ReactElement;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  if (data.length === 0) return null;

  return (
    <View testID={testID} style={styles.section}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${countLabel}`}
        accessibilityHint={t("cards.openGroupHint")}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}>
        <View style={[styles.icon, { backgroundColor: iconColor }]}>
          <Ionicons name={icon} size={20} color={ON_MEDIA} />
        </View>
        <View style={styles.headerText}>
          <View style={styles.titleLine}>
            <Text style={[styles.title, { color: tokens.textPrimary }]} numberOfLines={1}>
              {title}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={tokens.textTertiary} />
          </View>
          {description ? (
            <Text style={{ color: tokens.textSecondary, ...typography.callout }} numberOfLines={2}>
              {description}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityHint={t("cards.scrollHint")}
        style={styles.row}
        contentContainerStyle={styles.rowContent}
        data={data}
        keyExtractor={keyExtractor}
        initialNumToRender={initialNumToRender}
        renderItem={({ item }) => renderCard(item)}
        onEndReached={onEndReached}
        onEndReachedThreshold={onEndReached ? 0.5 : undefined}
        ListFooterComponent={footer}
      />
    </View>
  );
}

/** Big card of a row: the visual on top, then the bold title and one line of info. */
export function BigCard({
  testID,
  title,
  info,
  media,
  accessory,
  onPress,
}: {
  testID?: string;
  title: string;
  /** Left out when there is nothing to say (never "0 min"). */
  info?: { icon: IconName; text: string } | null;
  media: React.ReactNode;
  /** Small control at the bottom right (an add button). */
  accessory?: React.ReactNode;
  onPress: () => void;
}) {
  const { tokens } = useTheme();
  const width = useBigCardWidth();

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={info ? `${title}, ${info.text}` : title}
      style={({ pressed }) => [
        styles.card,
        { width, backgroundColor: tokens.surface, borderColor: tokens.separator },
        pressed && styles.cardPressed,
      ]}>
      <View style={[styles.media, { height: bigCardMediaHeight(width), backgroundColor: tokens.surfaceSecondary }]}>{media}</View>
      <View style={styles.body}>
        <View style={styles.bodyText}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
          {info ? (
            <View style={styles.info}>
              <Ionicons name={info.icon} size={14} color={tokens.textSecondary} />
              <Text style={{ color: tokens.textSecondary, ...typography.caption }} numberOfLines={1}>
                {info.text}
              </Text>
            </View>
          ) : null}
        </View>
        {accessory}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  header: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, minHeight: 44 },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  headerText: { flex: 1, gap: 2 },
  titleLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  title: { ...typography.title, flexShrink: 1 },
  // The row bleeds to the screen edges (the lists have a horizontal padding) so cards scroll under it.
  row: { marginHorizontal: -spacing.lg },
  rowContent: { paddingHorizontal: spacing.lg, gap: spacing.md },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  cardPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  media: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  body: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, minHeight: 68 },
  bodyText: { flex: 1, gap: 4 },
  cardTitle: { ...typography.headline, fontWeight: "700" },
  info: { flexDirection: "row", alignItems: "center", gap: 4 },
  pressed: { opacity: 0.7 },
});
