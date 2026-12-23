import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";

export interface ProfileIconTab<T extends string> {
  value: T;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
}

/**
 * Tabs of a profile (GYM-234), like Instagram and TikTok: an icon with a short label under it and
 * a line under the active tab. Same component on one's own profile and on another account's.
 */
export function ProfileIconTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: ProfileIconTab<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { tokens } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.row, { borderBottomColor: tokens.separator }]}>
      {tabs.map((tab) => {
        const selected = tab.value === value;
        const color = selected ? tokens.textPrimary : tokens.textSecondary;
        return (
          <Pressable
            key={tab.value}
            testID={`profile-tab-${tab.value}`}
            onPress={() => onChange(tab.value)}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
            <Ionicons name={tab.icon} size={22} color={color} />
            <Text style={[styles.label, { color }, selected && styles.labelSelected]} numberOfLines={1}>
              {tab.label}
            </Text>
            <View style={[styles.indicator, { backgroundColor: selected ? tokens.textPrimary : "transparent" }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "flex-end", gap: 2, paddingTop: spacing.xs },
  label: { ...typography.footnote },
  labelSelected: { fontWeight: "700" },
  indicator: { alignSelf: "stretch", height: 2, marginTop: spacing.xs, marginHorizontal: spacing.lg, borderRadius: 1 },
  pressed: { opacity: 0.7 },
});
