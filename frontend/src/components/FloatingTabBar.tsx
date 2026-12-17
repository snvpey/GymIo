import React from "react";
import { Animated, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialTopTabBarProps } from "@react-navigation/material-top-tabs";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { SHADOW_COLOR } from "@/theme/fixedColors";

const BAR_PADDING = spacing.sm;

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
export const FLOATING_TAB_BAR_HEIGHT = 68;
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
export function FloatingTabBar({ state, descriptors, navigation, position }: MaterialTopTabBarProps) {
  const { tokens, previewColors } = useTheme();
  const previewing = previewColors !== null;
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  // As wide as the phone allows (16 pt margins), capped so it stays a floating pill on big screens.
  const barWidth = Math.min(windowWidth - spacing.lg * 2, 380);
  const tabWidth = (barWidth - BAR_PADDING * 2) / state.routes.length;

  const focusedOptions = descriptors[state.routes[state.index].key].options as { tabBarStyle?: { display?: string } };
  // GYM-193: the theme preview panel takes the tab bar's place while it is open.
  if (focusedOptions.tabBarStyle?.display === "none" || previewing) {
    return null;
  }

  // "Smooth tab": one highlight pill that follows the pager's live position, so it glides with
  // the finger during a swipe and slides to the tapped tab. Like Instagram's bar, it stretches a
  // little while it travels between two tabs and settles back to its size on arrival.
  const indicatorX = position.interpolate({
    inputRange: state.routes.map((_, index) => index),
    outputRange: state.routes.map((_, index) => index * tabWidth),
    extrapolate: "clamp",
  });
  const stretchInput = state.routes.flatMap((_, index) => (index === 0 ? [0] : [index - 0.5, index]));
  const indicatorScaleX = position.interpolate({
    inputRange: stretchInput,
    outputRange: stretchInput.map((value) => (Number.isInteger(value) ? 1 : 1.3)),
    extrapolate: "clamp",
  });

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: insets.bottom + spacing.md }]}>
      <View style={[styles.bar, { width: barWidth, backgroundColor: tokens.surface, borderColor: tokens.separator }]}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              width: tabWidth - 8,
              backgroundColor: tokens.surfaceSecondary,
              transform: [{ translateX: indicatorX }, { scaleX: indicatorScaleX }],
            },
          ]}
        />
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
            <Pressable
              key={route.key}
              testID={`tab-${route.name}`}
              onPress={onPress}
              style={styles.tab}
              accessibilityRole="tab"
              // Icons only, like Instagram: the name stays for VoiceOver. Labels used to overflow
              // the highlight pill on narrow phones.
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              // react-native-web drops accessibilityState here: give the web its aria-selected too.
              aria-selected={focused}>
              {iconName && <Ionicons name={iconName} size={25} color={color} />}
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
    height: 60,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  tab: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  indicator: {
    position: "absolute",
    left: BAR_PADDING + 4,
    top: 6,
    bottom: 6,
    borderRadius: radius.pill,
  },
});
