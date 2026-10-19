import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialTopTabBarProps } from "@react-navigation/material-top-tabs";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Home: "home",
  Workouts: "barbell",
  Exercises: "fitness",
  Performance: "bar-chart",
  Profile: "person",
};
const TAB_ICONS_OUTLINE: Record<string, keyof typeof Ionicons.glyphMap> = {
  Home: "home-outline",
  Workouts: "barbell-outline",
  Exercises: "fitness-outline",
  Performance: "bar-chart-outline",
  Profile: "person-outline",
};

/**
 * Extra bottom clearance a screen's scrollable content needs to fully clear the floating bar
 * (bar height + its own bottom margin + a little breathing room). Screens add this to
 * `insets.bottom` in their content's bottom padding — see HomeScreen/PerformanceScreen for the
 * pattern (mirrors PROFILE_HEADER_BUTTON_CLEARANCE for the top safe area).
 */
export const FLOATING_TAB_BAR_HEIGHT = 72;
export const FLOATING_TAB_BAR_CLEARANCE = FLOATING_TAB_BAR_HEIGHT + spacing.md + spacing.lg;

/**
 * Floating pill-shaped bottom nav, matching the Figma design shared across every screen (a
 * rounded bar centered near the bottom, rather than the platform's default edge-to-edge tab bar).
 * Screens that scroll their own content are responsible for enough bottom padding to clear it —
 * this component only draws the bar itself.
 *
 * A screen with its own full-width mode (an edit form, a live session, the builder wizard) can
 * hide this bar entirely — instead of needing bottom clearance of its own — by calling
 * `navigation.setOptions({ tabBarStyle: { display: "none" } })` for that mode; see
 * WorkoutsScreen/ExercisesScreen for the pattern.
 */
export function FloatingTabBar({ state, descriptors, navigation }: MaterialTopTabBarProps) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const focusedOptions = descriptors[state.routes[state.index].key].options as { tabBarStyle?: { display?: string } };
  if (focusedOptions.tabBarStyle?.display === "none") {
    return null;
  }

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: insets.bottom + spacing.md }]}>
      <View style={[styles.bar, { backgroundColor: tokens.surface, borderTopColor: tokens.separator }]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = (options.title ?? route.name) as string;
          const focused = state.index === index;
          const iconName = focused ? TAB_ICONS[route.name] : TAB_ICONS_OUTLINE[route.name];
          const color = focused ? tokens.textPrimary : tokens.textSecondary;

          const onPress = () => {
            const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <Pressable key={route.key} testID={`tab-${route.name}`} onPress={onPress} style={styles.tab} hitSlop={4}>
              {iconName && <Ionicons name={iconName} size={22} color={color} />}
              <Text style={[styles.label, { color }]} numberOfLines={2}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  bar: {
    width: 320,
    height: 72,
    borderTopWidth: 1,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  tab: {
    width: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  label: {
    fontSize: 10,
    textAlign: "center",
  },
});
