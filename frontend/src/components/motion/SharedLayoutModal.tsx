import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { SHADOW_COLOR, scrim } from "@/theme/fixedColors";

type IoniconName = keyof typeof Ionicons.glyphMap;

/** Where the tapped row sits on screen, from measureInWindow. */
export interface OriginFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Measures a row before opening its detail, so the modal can grow out of it. */
export function measureOrigin(ref: React.RefObject<React.ComponentRef<typeof View> | null>): Promise<OriginFrame | null> {
  return new Promise((resolve) => {
    const node = ref.current;
    if (!node) {
      resolve(null);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}

const HEADER_HEIGHT = 56;
const ROW_PADDING = spacing.md;
const OPEN_SPRING = { damping: 24, stiffness: 230, mass: 0.9 };

/**
 * GYM-151, "modal shared layout" (motion.dev react-modal-shared-layout): the detail of a row is
 * not printed under it anymore, it opens in a card that grows out of the row itself. The card
 * starts on the row's own frame (same icon, same title, same place) and springs to its final
 * size in the middle of the screen while the rest dims; closing runs the same path back into the
 * row. The card's content is laid out at its final width from the start and only clipped while
 * the card grows, so the text never reflows during the motion.
 *
 * No reanimated in this project: the frame (left, top, width, height) is animated with the JS
 * driver, which is fine for a ~300 ms move. With "Réduire les animations" on, it just fades in
 * place.
 */
export function SharedLayoutModal({
  visible,
  origin,
  onClose,
  icon,
  title,
  children,
  footer,
  testID,
}: {
  visible: boolean;
  origin: OriginFrame | null;
  onClose: () => void;
  icon?: IoniconName;
  title: string;
  children: React.ReactNode;
  /** Pinned under the scrolling body (actions such as "Activer"). */
  footer?: React.ReactNode;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const [bodyHeight, setBodyHeight] = useState<number | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const opened = useRef(false);

  const targetWidth = Math.min(screenWidth - spacing.lg * 2, 520);
  const targetLeft = (screenWidth - targetWidth) / 2;
  const maxHeight = screenHeight - insets.top - insets.bottom - spacing.xxl * 2;
  const footerSpace = footer ? footerHeight : 0;
  const maxBody = Math.max(120, maxHeight - HEADER_HEIGHT - footerSpace);
  const targetHeight = HEADER_HEIGHT + Math.min(bodyHeight ?? 0, maxBody) + footerSpace;
  const targetTop = Math.max(insets.top + spacing.xl, (screenHeight - targetHeight) / 2);

  const from: OriginFrame =
    origin && !reducedMotion
      ? origin
      : { x: targetLeft, y: targetTop, width: targetWidth, height: targetHeight };

  useEffect(() => {
    if (visible) {
      setMounted(true);
      opened.current = false;
      progress.setValue(0);
      return;
    }
    if (!mounted) return;
    Animated.timing(progress, {
      toValue: 0,
      duration: reducedMotion ? 160 : 260,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        setMounted(false);
        setBodyHeight(null);
        setFooterHeight(0);
      }
    });
  }, [visible, mounted, progress, reducedMotion]);

  // Start growing once the body has been measured, so the card knows its final height.
  useEffect(() => {
    if (!visible || !mounted || bodyHeight == null || opened.current) return;
    if (footer && footerHeight === 0) return;
    opened.current = true;
    AccessibilityInfo.announceForAccessibility?.(title);
    if (reducedMotion) {
      Animated.timing(progress, { toValue: 1, duration: 180, useNativeDriver: false }).start();
    } else {
      Animated.spring(progress, { toValue: 1, ...OPEN_SPRING, useNativeDriver: false }).start();
    }
  }, [visible, mounted, bodyHeight, footer, footerHeight, progress, reducedMotion, title]);

  if (!mounted) return null;

  const frame = {
    left: progress.interpolate({ inputRange: [0, 1], outputRange: [from.x, targetLeft] }),
    top: progress.interpolate({ inputRange: [0, 1], outputRange: [from.y, targetTop] }),
    width: progress.interpolate({ inputRange: [0, 1], outputRange: [from.width, targetWidth] }),
    height: progress.interpolate({ inputRange: [0, 1], outputRange: [from.height, targetHeight] }),
    borderRadius: progress.interpolate({ inputRange: [0, 1], outputRange: [radius.md, radius.lg] }),
    opacity: reducedMotion || !origin ? progress : 1,
  };
  const contentOpacity = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });
  const backdropOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdropOpacity }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
        />
      </Animated.View>

      <Animated.View
        testID={testID}
        accessibilityViewIsModal
        style={[styles.card, { backgroundColor: tokens.surface }, frame]}>
        {/* Fixed final width: only the card's clip grows, the layout inside never reflows. */}
        <View style={{ width: targetWidth }}>
          <View style={styles.header}>
            {icon && (
              <View style={[styles.icon, { backgroundColor: tokens.surfaceSecondary }]}>
                <Ionicons name={icon} size={18} color={tokens.textPrimary} />
              </View>
            )}
            <Text style={[styles.title, { color: tokens.textPrimary }]} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
            <Animated.View style={{ opacity: contentOpacity }}>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t("common.close")}
                style={[styles.close, { backgroundColor: tokens.surfaceSecondary }]}>
                <Ionicons name="close" size={16} color={tokens.textPrimary} />
              </Pressable>
            </Animated.View>
          </View>

          <Animated.View style={{ opacity: contentOpacity }}>
            <ScrollView
              style={{ height: bodyHeight == null ? maxBody : Math.min(bodyHeight, maxBody) }}
              scrollEnabled={bodyHeight != null && bodyHeight > maxBody}
              showsVerticalScrollIndicator={false}>
              <View
                style={styles.body}
                onLayout={(event) => {
                  const height = Math.ceil(event.nativeEvent.layout.height);
                  setBodyHeight((current) => (current === height ? current : height));
                }}>
                {children}
              </View>
            </ScrollView>
            {footer && (
              <View
                style={[styles.footer, { borderTopColor: tokens.separator }]}
                onLayout={(event) => setFooterHeight(Math.ceil(event.nativeEvent.layout.height))}>
                {footer}
              </View>
            )}
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
  );
}

/**
 * A settings-style row (icon, label, optional value) whose detail opens in a SharedLayoutModal.
 * `trailing` (a Switch, a small button) stays usable in the row itself.
 */
export function DetailRow({
  icon,
  label,
  value,
  trailing,
  detailTitle,
  children,
  footer,
  testID,
  danger,
}: {
  icon?: IoniconName;
  label: string;
  value?: string;
  trailing?: React.ReactNode;
  /** Defaults to the label. */
  detailTitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  testID?: string;
  danger?: boolean;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const rowRef = useRef<React.ComponentRef<typeof View>>(null);
  const [origin, setOrigin] = useState<OriginFrame | null>(null);
  const [open, setOpen] = useState(false);

  const openDetail = async () => {
    setOrigin(await measureOrigin(rowRef));
    setOpen(true);
  };

  return (
    <>
      <View ref={rowRef} collapsable={false}>
        <Pressable
          testID={testID}
          onPress={openDetail}
          accessibilityRole="button"
          accessibilityLabel={value ? `${label}, ${value}` : label}
          accessibilityHint={t("common.openDetail")}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: tokens.surfaceSecondary }]}>
          {icon && (
            <View style={[styles.icon, { backgroundColor: tokens.surfaceSecondary }]}>
              <Ionicons name={icon} size={18} color={danger ? tokens.error : tokens.textPrimary} />
            </View>
          )}
          <Text
            style={[styles.rowLabel, { color: danger ? tokens.error : tokens.textPrimary }, !value && styles.grow]}
            numberOfLines={1}>
            {label}
          </Text>
          {value != null && (
            <Text style={[styles.rowValue, { color: tokens.textSecondary }]} numberOfLines={1}>
              {value}
            </Text>
          )}
          {trailing ?? <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />}
        </Pressable>
      </View>
      <SharedLayoutModal
        visible={open}
        origin={origin}
        onClose={() => setOpen(false)}
        icon={icon}
        title={detailTitle ?? label}
        footer={footer}>
        {children}
      </SharedLayoutModal>
    </>
  );
}

/** Body text for a detail card: one comfortable paragraph style everywhere. */
export function DetailText({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  const { tokens } = useTheme();
  return <Text style={[styles.detailText, { color: muted ? tokens.textSecondary : tokens.textPrimary }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: scrim(0.4) },
  card: {
    position: "absolute",
    overflow: "hidden",
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  header: { height: HEADER_HEIGHT, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: ROW_PADDING },
  icon: { width: 32, height: 32, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 15, fontWeight: "600" },
  close: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
  footer: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingHorizontal: ROW_PADDING },
  rowLabel: { fontSize: 15, fontWeight: "500", flexShrink: 1 },
  rowValue: { flex: 1, fontSize: 15, textAlign: "right" },
  grow: { flex: 1 },
  detailText: { fontSize: 15, lineHeight: 21 },
});
