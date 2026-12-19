import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { radius } from "@/theme/tokens";
import { scrim } from "@/theme/fixedColors";

/**
 * "Warp overlay" (motion.dev react-warp-overlay): when an overlay opens, the whole app behind it
 * tips back in perspective, shrinks and dims, as if pushed away, while the overlay springs in on
 * top. WarpProvider owns the shared progress value, WarpStage applies the transform to the app,
 * and WarpModal is the overlay that drives it.
 */

interface WarpContextValue {
  progress: Animated.Value;
  acquire: () => void;
  release: () => void;
  active: boolean;
}

const fallbackProgress = new Animated.Value(0);
const WarpContext = createContext<WarpContextValue>({
  progress: fallbackProgress,
  acquire: () => undefined,
  release: () => undefined,
  active: false,
});

const OPEN_EASE = Easing.bezier(0.2, 0.9, 0.25, 1);

export function WarpProvider({ children }: { children: React.ReactNode }) {
  const progress = useRef(new Animated.Value(0)).current;
  const openCount = useRef(0);
  const [active, setActive] = useState(false);

  const acquire = useCallback(() => {
    openCount.current += 1;
    setActive(true);
    Animated.timing(progress, { toValue: 1, duration: 420, easing: OPEN_EASE, useNativeDriver: true }).start();
  }, [progress]);

  const release = useCallback(() => {
    openCount.current = Math.max(0, openCount.current - 1);
    if (openCount.current > 0) return;
    Animated.timing(progress, { toValue: 0, duration: 360, easing: OPEN_EASE, useNativeDriver: true }).start(({ finished }) => {
      if (finished && openCount.current === 0) setActive(false);
    });
  }, [progress]);

  const value = useMemo(() => ({ progress, acquire, release, active }), [progress, acquire, release, active]);
  return <WarpContext.Provider value={value}>{children}</WarpContext.Provider>;
}

/** Wrap the app's main content: it is what gets pushed back while a WarpModal is open. */
export function WarpStage({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { progress, active } = useContext(WarpContext);
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] });
  const rotateX = progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "9deg"] });
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 18] });
  const dim = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] });

  return (
    <Animated.View
      style={[
        style,
        { flex: 1 },
        // Rounded, clipped corners only while warped (borderRadius can't run on the native driver).
        active && styles.warped,
        { transform: [{ perspective: 900 }, { translateY }, { rotateX }, { scale }] },
      ]}>
      {children}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: scrim(1), opacity: dim }]} />
    </Animated.View>
  );
}

/**
 * Full-screen overlay that warps the app behind it. `placement` = "center" for a dialog-like card
 * (command palette), "bottom" for a sheet (avatar picker).
 */
export function WarpModal({
  visible,
  onClose,
  children,
  placement = "center",
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  placement?: "center" | "top" | "bottom";
}) {
  const { acquire, release } = useContext(WarpContext);
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      acquire();
      appear.setValue(reducedMotion ? 1 : 0);
      Animated.spring(appear, { toValue: 1, damping: 20, stiffness: 210, mass: 0.9, useNativeDriver: true }).start();
      return () => release();
    }
    Animated.timing(appear, { toValue: 0, duration: 200, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
    return undefined;
  }, [visible, acquire, release, reducedMotion, appear]);

  if (!mounted) return null;

  const fromY = placement === "bottom" ? 120 : placement === "top" ? -40 : 40;
  const translateY = appear.interpolate({ inputRange: [0, 1], outputRange: [fromY, 0] });
  const scale = appear.interpolate({ inputRange: [0, 1], outputRange: [placement === "bottom" ? 1 : 0.92, 1] });
  const opacity = appear.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] });

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View
        style={[
          styles.overlay,
          placement === "bottom" && styles.overlayBottom,
          placement === "top" && styles.overlayTop,
        ]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: appear }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" />
        </Animated.View>
        <Animated.View style={[styles.content, { opacity, transform: [{ translateY }, { scale }] }]}>{children}</Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  warped: { borderRadius: radius.lg, overflow: "hidden" },
  overlay: { flex: 1, justifyContent: "center", padding: 16 },
  overlayTop: { justifyContent: "flex-start", paddingTop: 72 },
  overlayBottom: { justifyContent: "flex-end", padding: 0 },
  backdrop: { backgroundColor: scrim(0.25) },
  content: { width: "100%", maxWidth: 520, alignSelf: "center" },
});
