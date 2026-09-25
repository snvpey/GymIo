import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { PROFILE_ACCENT } from "./profileDesign";

/**
 * Fixed header matching the Figma profile mockup (back chevron / centered title / right action)
 * for every Profile* drill-down screen - ProfileNavigator hides the native-stack header for these
 * routes so this replaces it, the same way ProfileHomeScreen and CreateExerciseForm already draw
 * their own headers elsewhere in the app.
 */
export function ProfileSubScreenHeader({
  title,
  rightLabel,
  onRightPress,
  rightDisabled,
}: {
  title: string;
  rightLabel?: string;
  onRightPress?: () => void;
  rightDisabled?: boolean;
}) {
  const { tokens } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: insets.top }]}>
      <Pressable onPress={() => navigation.goBack()} style={styles.sideSlot} hitSlop={8}>
        <Ionicons name="chevron-back" size={22} color={tokens.textPrimary} />
      </Pressable>
      <Text style={{ color: tokens.textPrimary, ...typography.body }} numberOfLines={1}>
        {title}
      </Text>
      {rightLabel ? (
        <Pressable
          onPress={onRightPress}
          disabled={!onRightPress || rightDisabled}
          hitSlop={8}
          style={[styles.sideSlot, styles.rightSlot]}>
          <Text
            style={{
              color: onRightPress && !rightDisabled ? PROFILE_ACCENT : tokens.textTertiary,
              ...typography.caption,
              fontWeight: "600",
              textAlign: "right",
            }}
            numberOfLines={1}>
            {rightLabel}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.sideSlot} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 64,
    paddingHorizontal: spacing.lg,
  },
  sideSlot: { width: 40, alignItems: "flex-start", justifyContent: "center" },
  rightSlot: { alignItems: "flex-end" },
});
