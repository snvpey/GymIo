import React, { useRef } from "react";
import { Animated, NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { userService } from "@/services/userService";
import { Avatar } from "./Avatar";

const ICON_SIZE = 32;
const TOP_OFFSET = spacing.sm;

/**
 * How much top padding a screen's scrollable content needs to clear this button without
 * overlapping it — screens rendering `<ProfileHeaderButton />` must add this on top of
 * `insets.top` (was a fixed `spacing.xxl`, which was a few pixels too little).
 */
export const PROFILE_HEADER_BUTTON_CLEARANCE = TOP_OFFSET + ICON_SIZE + spacing.md;

// How far the button travels (and fades) when it hides — enough to clear the icon fully so no
// sliver stays visible under the status bar/notch.
const HIDE_DISTANCE = 64;
// Ignore scroll deltas smaller than this before flipping direction, so the small rubber-band
// jitter iOS reports on every scroll (and Android's occasional 1-2px noise) doesn't flicker the
// button in and out.
const DIRECTION_THRESHOLD = 8;

/**
 * Classic "collapsing header" behavior for the ProfileHeaderButton: hides while the user scrolls
 * down a list, reappears as soon as they scroll back up (per user request — the button used to
 * always stay fixed in place per an earlier fix, which the user then reported as "il ne descend
 * pas quand on scroll"; always-visible and always-scrolls-away were both rejected in favor of
 * this hide-down/show-up compromise). Each of the 4 root tab screens creates one instance, wires
 * `onScroll` into its own ScrollView/FlatList, and passes `hideProgress` to <ProfileHeaderButton>.
 */
export function useHeaderScrollVisibility() {
  const hideProgress = useRef(new Animated.Value(0)).current; // 0 = shown, 1 = hidden
  const lastOffsetRef = useRef(0);
  const directionRef = useRef<"up" | "down">("up");

  const animateTo = (toValue: 0 | 1) => {
    Animated.timing(hideProgress, { toValue, duration: 220, useNativeDriver: true }).start();
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    const delta = offsetY - lastOffsetRef.current;
    lastOffsetRef.current = offsetY;

    // Always show near the top - avoids the button hiding from a tiny overscroll/bounce right as
    // a scroll gesture starts, and guarantees it's back before the user reaches the top anyway.
    if (offsetY <= 0) {
      if (directionRef.current !== "up") directionRef.current = "up";
      animateTo(0);
      return;
    }

    // Don't start hiding until there's actually scrollable content beyond the viewport.
    // contentSize is not always available on the event; we rely on a minimum offset heuristic.
    // This prevents the button from disappearing on short screens where scrolling barely moves.
    if (offsetY < 40) return;

    if (Math.abs(delta) < DIRECTION_THRESHOLD) return;

    const nextDirection = delta > 0 ? "down" : "up";
    if (nextDirection !== directionRef.current) {
      directionRef.current = nextDirection;
      animateTo(nextDirection === "down" ? 1 : 0);
    }
  };

  return { onScroll, hideProgress };
}

/**
 * Small avatar shortcut to the Profile tab, shown near the top-left of root tab screens.
 * `hideProgress` (from `useHeaderScrollVisibility`) is optional so any other future caller can
 * still render this always-visible, matching the previous behavior.
 */
export function ProfileHeaderButton({ hideProgress }: { hideProgress?: Animated.Value }) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { t } = useTranslation();
  // Same cached query as the Profile tab: the user's photo or initials, everywhere (GYM-125).
  const profile = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile }).data;

  const animatedStyle = hideProgress && {
    opacity: hideProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ translateY: hideProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -HIDE_DISTANCE] }) }],
  };

  return (
    <Animated.View
      style={[styles.button, { top: insets.top + TOP_OFFSET }, animatedStyle]}
      // Keeps the hidden button from swallowing touches meant for content underneath it - only
      // matters while it's translated off-screen, since box-none still lets its own Pressable
      // receive taps whenever it's actually showing.
      pointerEvents="box-none">
      <Pressable
        testID="profile-header-button"
        onPress={() => navigation.navigate("Profile")}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t("tabs.profile")}>
        {profile ? (
          <Avatar
            uri={profile.avatarUrl}
            firstName={profile.firstName}
            lastName={profile.lastName}
            displayName={profile.displayName}
            size={ICON_SIZE}
            backgroundColor={tokens.surfaceSecondary}
            textColor={tokens.textPrimary}
          />
        ) : (
          <Ionicons name="person-circle" size={ICON_SIZE} color={tokens.textSecondary} />
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    left: spacing.lg,
    zIndex: 10,
    // zIndex alone isn't reliably honored against a later-declared sibling ScrollView on every
    // RN version/platform (this is what was letting scrolled content paint over the button and
    // made it seem to "disappear" while scrolling) — elevation covers Android, and screens now
    // additionally render this component LAST so paint order alone guarantees it stays on top.
    elevation: 10,
  },
});
