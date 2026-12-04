import React from "react";
import { FadeSlideIn } from "./FadeSlideIn";

/**
 * The one transition used when a tab swaps what it shows in place (list, detail, edit, session):
 * a short fade with a small rise, replayed each time `transitionKey` changes (GYM-123). Same
 * motion everywhere, and none at all with the system "reduce motion" setting (FadeSlideIn).
 */
export function ScreenTransition({ transitionKey, children }: { transitionKey: string; children: React.ReactNode }) {
  return (
    <FadeSlideIn key={transitionKey} distance={8} duration={220} style={{ flex: 1 }}>
      {children}
    </FadeSlideIn>
  );
}
