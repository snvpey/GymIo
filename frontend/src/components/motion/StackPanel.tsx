import React, { useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextStyle,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, typography } from "@/theme/tokens";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { SHADOW_COLOR } from "@/theme/fixedColors";

export interface StackPanelPage {
  title: string;
  render: () => React.ReactNode;
}

/** Given to the root content: rows call it with their key and the ref of their label text. */
export type OpenStackPage = (key: string, labelRef: React.RefObject<React.ComponentRef<typeof Text> | null>) => void;

const EASE = Easing.bezier(0.32, 0.72, 0, 1); // iOS push curve
const TITLE_STYLE: TextStyle = { ...typography.headline };

interface Flight {
  label: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  started: boolean;
}

/**
 * Drill-down panel like a phone's Settings (kokonutui stack-panel). Tapping a row slides its page
 * in from the right while the row's label flies up into the header and becomes the page title;
 * a swipe right (or the back chevron) slides it away again.
 */
export function StackPanel({
  rootTitle,
  pages,
  renderRoot,
  onExit,
  headerTopInset = 0,
}: {
  rootTitle: string;
  pages: Record<string, StackPanelPage>;
  renderRoot: (open: OpenStackPage) => React.ReactNode;
  onExit: () => void;
  headerTopInset?: number;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const progress = useRef(new Animated.Value(0)).current; // 0 = root, 1 = page
  const flyProgress = useRef(new Animated.Value(0)).current;
  const containerRef = useRef<React.ComponentRef<typeof View>>(null);
  const titleSlotRef = useRef<React.ComponentRef<typeof View>>(null);
  const widthRef = useRef(0);
  widthRef.current = width;

  const animateTo = (toValue: 0 | 1, onDone?: () => void) => {
    if (reducedMotion) {
      progress.setValue(toValue);
      onDone?.();
      return;
    }
    Animated.timing(progress, { toValue, duration: 420, easing: EASE, useNativeDriver: true }).start(({ finished }) => {
      if (finished) onDone?.();
    });
  };

  const open: OpenStackPage = (key, labelRef) => {
    if (!pages[key]) return;
    setOpenKey(key);
    animateTo(1);
    if (reducedMotion || !labelRef.current || !containerRef.current || !titleSlotRef.current) return;
    const container = containerRef.current;
    const slot = titleSlotRef.current;
    labelRef.current.measureInWindow((labelX, labelY) => {
      container.measureInWindow((originX, originY) => {
        slot.measureInWindow((slotX, slotY, slotWidth) => {
          // toX is the slot's centre for now: the real target depends on the text's own width,
          // known once the flying label has laid out (startFlight).
          flyProgress.setValue(0);
          setFlight({
            label: pages[key].title,
            fromX: labelX - originX,
            fromY: labelY - originY,
            toX: slotX - originX + slotWidth / 2,
            toY: slotY - originY,
            started: false,
          });
        });
      });
    });
  };

  const startFlight = (event: LayoutChangeEvent) => {
    if (!flight || flight.started) return;
    const textWidth = event.nativeEvent.layout.width;
    setFlight({ ...flight, toX: flight.toX - textWidth / 2, started: true });
    Animated.timing(flyProgress, { toValue: 1, duration: 420, easing: EASE, useNativeDriver: true }).start(() =>
      setFlight(null),
    );
  };

  const close = () => {
    setFlight(null);
    animateTo(0, () => setOpenKey(null));
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dx > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_e, g) => {
        const w = widthRef.current || 1;
        progress.setValue(Math.max(0, Math.min(1, 1 - g.dx / w)));
      },
      onPanResponderRelease: (_e, g) => {
        const w = widthRef.current || 1;
        if (g.dx > w * 0.3 || g.vx > 0.5) {
          closeRef.current();
        } else {
          Animated.timing(progress, { toValue: 1, duration: 220, easing: EASE, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.timing(progress, { toValue: 1, duration: 220, easing: EASE, useNativeDriver: true }).start();
      },
    }),
  ).current;

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  const rootTranslate = progress.interpolate({ inputRange: [0, 1], outputRange: [0, -width * 0.28] });
  const rootOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] });
  const pageTranslate = progress.interpolate({ inputRange: [0, 1], outputRange: [width, 0] });
  const rootTitleOpacity = progress.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" });
  const pageTitleOpacity = progress.interpolate({ inputRange: [0.5, 1], outputRange: [0, 1], extrapolate: "clamp" });
  const page = openKey ? pages[openKey] : null;

  return (
    <View ref={containerRef} style={styles.container} onLayout={onLayout} collapsable={false}>
      <View style={[styles.header, { paddingTop: headerTopInset }]}>
        <Pressable
          onPress={openKey ? close : onExit}
          hitSlop={10}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}>
          <Ionicons name="chevron-back" size={24} color={tokens.textPrimary} />
        </Pressable>
        <View ref={titleSlotRef} style={styles.titleSlot} collapsable={false}>
          <Animated.Text style={[TITLE_STYLE, styles.title, { color: tokens.textPrimary, opacity: rootTitleOpacity }]} numberOfLines={1}>
            {rootTitle}
          </Animated.Text>
          {page && (
            <Animated.Text
              style={[
                TITLE_STYLE,
                styles.title,
                StyleSheet.absoluteFill,
                { color: tokens.textPrimary, opacity: flight ? 0 : pageTitleOpacity },
              ]}
              numberOfLines={1}>
              {page.title}
            </Animated.Text>
          )}
        </View>
        <View style={styles.back} />
      </View>

      <View style={styles.body}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: rootOpacity, transform: [{ translateX: rootTranslate }] }]}
          pointerEvents={openKey ? "none" : "auto"}>
          {renderRoot(open)}
        </Animated.View>
        {page && width > 0 && (
          <Animated.View
            {...swipe.panHandlers}
            style={[
              StyleSheet.absoluteFill,
              styles.pageShadow,
              { backgroundColor: tokens.groupedBackground, transform: [{ translateX: pageTranslate }] },
            ]}>
            {page.render()}
          </Animated.View>
        )}
      </View>

      {flight && (
        <Animated.Text
          pointerEvents="none"
          numberOfLines={1}
          onLayout={startFlight}
          style={[
            styles.flying,
            {
              color: tokens.textPrimary,
              opacity: flight.started ? 1 : 0,
              transform: [
                {
                  translateX: flyProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [flight.fromX, flight.toX],
                  }),
                },
                {
                  translateY: flyProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [flight.fromY, flight.toY],
                  }),
                },
              ],
            },
          ]}>
          {flight.label}
        </Animated.Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.md, minHeight: 56 },
  back: { width: 44, height: 44, alignItems: "flex-start", justifyContent: "center" },
  titleSlot: { flex: 1, height: 24, justifyContent: "center" },
  title: { textAlign: "center" },
  body: { flex: 1 },
  pageShadow: {
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: -6, height: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  flying: {
    ...TITLE_STYLE,
    position: "absolute",
    top: 0,
    left: 0,
  },
});
