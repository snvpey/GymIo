import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";

const ICON_SIZE = 32;
const TOP_OFFSET = spacing.sm;

/**
 * How much top padding a screen's scrollable content needs to clear this button without
 * overlapping it — screens rendering `<ProfileHeaderButton />` must add this on top of
 * `insets.top` (was a fixed `spacing.xxl`, which was a few pixels too little).
 */
export const PROFILE_HEADER_BUTTON_CLEARANCE = TOP_OFFSET + ICON_SIZE + spacing.md;

/** Small avatar shortcut to the Profile tab, shown near the top-left of root tab screens. */
export function ProfileHeaderButton() {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  return (
    <Pressable
      onPress={() => navigation.navigate("Profile")}
      style={[styles.button, { top: insets.top + TOP_OFFSET }]}
      hitSlop={8}>
      <Ionicons name="person-circle" size={ICON_SIZE} color={tokens.textSecondary} />
    </Pressable>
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
