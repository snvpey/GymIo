import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { ProgressBar } from "./Loader";

// Short requests (cache hits, a quick refetch) should not flash a bar.
const SHOW_DELAY_MS = 180;

/**
 * Loader between pages: a thin indeterminate progress bar under the status bar whenever the app
 * is waiting on the backend (page data loading after a tab change, a save in flight). It sits
 * above every screen, so each screen does not need its own spinner for background refreshes.
 */
export function GlobalFetchBar() {
  const insets = useSafeAreaInsets();
  const fetching = useIsFetching();
  const mutating = useIsMutating();
  const busy = fetching + mutating > 0;
  const [shown, setShown] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!busy) {
      setShown(false);
      return undefined;
    }
    const timer = setTimeout(() => setShown(true), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  useEffect(() => {
    Animated.timing(opacity, { toValue: shown ? 1 : 0, duration: shown ? 160 : 260, useNativeDriver: true }).start();
  }, [shown, opacity]);

  return (
    <Animated.View pointerEvents="none" style={[styles.bar, { top: insets.top, opacity }]}>
      {shown && <ProgressBar height={3} />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, zIndex: 50, elevation: 50 },
});
