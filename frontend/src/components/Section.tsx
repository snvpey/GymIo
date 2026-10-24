import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";

/**
 * Grouped section used by the detail and form screens (workout detail, workout form, exercise
 * detail): a plain headline title, an optional caption on the right, then the content. With
 * `card`, the content sits on one surface (iOS inset grouped list); without it, the children
 * bring their own surfaces (search field, list of rows...).
 */
export function Section({
  title,
  aside,
  card = true,
  footer,
  children,
  contentStyle,
}: {
  title: string;
  aside?: string;
  card?: boolean;
  footer?: string;
  children: React.ReactNode;
  contentStyle?: ViewStyle;
}) {
  const { tokens } = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: tokens.textPrimary }]} accessibilityRole="header">
          {title}
        </Text>
        {aside != null && <Text style={[styles.aside, { color: tokens.textSecondary }]}>{aside}</Text>}
      </View>
      {card ? <View style={[styles.card, { backgroundColor: tokens.surface }, contentStyle]}>{children}</View> : <View style={contentStyle}>{children}</View>}
      {footer != null && <Text style={[styles.footer, { color: tokens.textTertiary }]}>{footer}</Text>}
    </View>
  );
}

/** Hairline between the rows of a grouped card, inset like iOS lists. */
export function RowDivider({ inset = 0 }: { inset?: number }) {
  const { tokens } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: tokens.separator, marginLeft: inset }} />;
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: spacing.xs },
  title: { ...typography.headline },
  aside: { ...typography.caption, fontVariant: ["tabular-nums"] },
  card: { borderRadius: radius.lg, overflow: "hidden" },
  footer: { ...typography.caption, paddingHorizontal: spacing.xs, lineHeight: 18 },
});
