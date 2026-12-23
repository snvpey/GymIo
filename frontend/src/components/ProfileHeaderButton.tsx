import React, { useEffect, useRef, useState } from "react";
import { Animated, Modal, NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { userService } from "@/services/userService";
import { useAuthStore } from "@/auth/useAuthStore";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { UserAvatar } from "./avatar/UserAvatar";
import { ThemeSwitch } from "./motion/ThemeSwitch";
import { useDeviceInsets } from "./TopBanners";
import { SHADOW_COLOR } from "@/theme/fixedColors";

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
  // GYM-229: 1 once the content has left the top, so the header band behind the button shows.
  const scrolled = useRef(new Animated.Value(0)).current;
  const scrolledRef = useRef(false);
  const lastOffsetRef = useRef(0);
  const directionRef = useRef<"up" | "down">("up");

  const animateTo = (toValue: 0 | 1) => {
    Animated.timing(hideProgress, { toValue, duration: 220, useNativeDriver: true }).start();
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    const isScrolled = offsetY > 4;
    if (isScrolled !== scrolledRef.current) {
      scrolledRef.current = isScrolled;
      scrolled.setValue(isScrolled ? 1 : 0);
    }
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

  return { onScroll, hideProgress, scrolled };
}

/**
 * Avatar shortcut near the top-left of root tab screens. A tap opens the profile dropdown
 * (kokonutui profile-dropdown): who is signed in, the light/dark switch, and the shortcuts to the
 * profile, Réglages and sign-out. `hideProgress` (from `useHeaderScrollVisibility`) is optional so
 * any other caller can render it always visible.
 */
export function ProfileHeaderButton({ hideProgress, scrolled }: { hideProgress?: Animated.Value; scrolled?: Animated.Value }) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  // The dropdown is a full-screen modal: place it from the real device inset, not the 0 that
  // TopBanners hands the screens while a banner is showing.
  const deviceInsets = useDeviceInsets();
  // Same cached query as the Profile tab: the user's photo or initials, everywhere (GYM-125).
  const profile = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile }).data;

  const animatedStyle = hideProgress && {
    opacity: hideProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ translateY: hideProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -HIDE_DISTANCE] }) }],
  };

  // GYM-229: the status bar never shows content under the clock, and once the content has
  // scrolled, a band the height of the button's row sits behind the button while it shows, so it
  // no longer overlaps the tabs and cards.
  const bandOpacity = scrolled
    ? hideProgress
      ? Animated.multiply(scrolled, hideProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }))
      : scrolled
    : 0;

  return (
    <>
      <Animated.View
        testID="profile-header-band"
        pointerEvents="none"
        style={[
          styles.band,
          { height: insets.top + PROFILE_HEADER_BUTTON_CLEARANCE, backgroundColor: tokens.groupedBackground, borderBottomColor: tokens.separator },
          { opacity: bandOpacity },
        ]}
      />
      <View testID="status-bar-scrim" pointerEvents="none" style={[styles.band, styles.scrim, { height: insets.top, backgroundColor: tokens.groupedBackground }]} />
      <Animated.View
        style={[styles.button, { top: insets.top + TOP_OFFSET }, animatedStyle]}
        // Keeps the hidden button from swallowing touches meant for content underneath it - only
        // matters while it's translated off-screen, since box-none still lets its own Pressable
        // receive taps whenever it's actually showing.
        pointerEvents="box-none">
        <Pressable
          testID="profile-header-button"
          onPress={() => setMenuOpen(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t("profile.menuOpen")}>
          {profile ? (
            <UserAvatar
              avatarUrl={profile.avatarUrl}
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
        <ProfileDropdown visible={menuOpen} onClose={() => setMenuOpen(false)} top={deviceInsets.top + TOP_OFFSET + ICON_SIZE + spacing.sm} />
      </Animated.View>
    </>
  );
}

/** The dropdown itself: springs open from the avatar's corner, rows arrive one after the other. */
function ProfileDropdown({ visible, onClose, top }: { visible: boolean; onClose: () => void; top: number }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const navigation = useNavigation<any>();
  const reducedMotion = useReducedMotion();
  const logout = useAuthStore((state) => state.logout);
  const profile = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile }).data;
  const [mounted, setMounted] = useState(visible);
  const open = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      open.setValue(reducedMotion ? 1 : 0);
      Animated.spring(open, { toValue: 1, damping: 18, stiffness: 260, mass: 0.8, useNativeDriver: true }).start();
      return;
    }
    Animated.timing(open, { toValue: 0, duration: 140, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, reducedMotion, open]);

  if (!mounted) return null;

  const go = (action: () => void) => {
    onClose();
    // Let the menu close before the screen changes under it.
    setTimeout(action, 150);
  };

  const items: { key: string; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; destructive?: boolean }[] = [
    { key: "profile", icon: "person-outline", label: t("profile.menuMyProfile"), onPress: () => go(() => navigation.navigate("Profile", { screen: "MyProfile" })) },
    { key: "settings", icon: "settings-outline", label: t("profile.menuSettings"), onPress: () => go(() => navigation.navigate("Settings", { screen: "ProfileSettings" })) },
    { key: "logout", icon: "log-out-outline", label: t("auth.logout"), onPress: () => go(logout), destructive: true },
  ];

  const cardStyle = {
    opacity: open.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
    transform: [
      { translateY: open.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) },
      { scale: open.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) },
    ],
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("common.cancel")} />
      <Animated.View
        testID="profile-dropdown"
        style={[
          styles.menu,
          { top, backgroundColor: tokens.surface, borderColor: tokens.separator, transformOrigin: "top left" },
          cardStyle,
        ]}>
        {profile && (
          <View style={styles.menuHeader}>
            <UserAvatar
              avatarUrl={profile.avatarUrl}
              firstName={profile.firstName}
              lastName={profile.lastName}
              displayName={profile.displayName}
              size={40}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ color: tokens.textPrimary, fontSize: 15, fontWeight: "600" }} numberOfLines={1}>
                {profile.displayName}
              </Text>
              <Text style={{ color: tokens.textSecondary, fontSize: 13 }} numberOfLines={1}>
                {profile.email}
              </Text>
            </View>
          </View>
        )}
        <View style={[styles.menuDivider, { backgroundColor: tokens.separator }]} />
        <View style={styles.menuRow}>
          <Ionicons name="contrast-outline" size={18} color={tokens.textPrimary} />
          <Text style={[styles.menuLabel, { color: tokens.textPrimary }]}>{t("profile.appearanceDarkToggle")}</Text>
          <ThemeSwitch />
        </View>
        <View style={[styles.menuDivider, { backgroundColor: tokens.separator }]} />
        {items.map((item, index) => {
          const color = item.destructive ? tokens.error : tokens.textPrimary;
          const start = 0.25 + index * 0.15;
          return (
            <Animated.View
              key={item.key}
              style={{
                opacity: open.interpolate({ inputRange: [0, start, Math.min(1, start + 0.3)], outputRange: [0, 0, 1], extrapolate: "clamp" }),
                transform: [
                  {
                    translateX: open.interpolate({
                      inputRange: [0, start, Math.min(1, start + 0.3)],
                      outputRange: [-8, -8, 0],
                      extrapolate: "clamp",
                    }),
                  },
                ],
              }}>
              <Pressable
                onPress={item.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: tokens.surfaceSecondary }]}>
                <Ionicons name={item.icon} size={18} color={color} />
                <Text style={[styles.menuLabel, { color }]}>{item.label}</Text>
              </Pressable>
            </Animated.View>
          );
        })}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  band: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 9, elevation: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  scrim: { borderBottomWidth: 0 },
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
  menu: {
    position: "absolute",
    left: spacing.lg,
    width: 280,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.sm,
    overflow: "hidden",
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
  menuHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  menuDivider: { height: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
  menuRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 48, paddingHorizontal: spacing.lg },
  menuLabel: { flex: 1, fontSize: 15 },
});
