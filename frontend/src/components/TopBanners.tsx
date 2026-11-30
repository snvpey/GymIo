import React, { createContext, useContext, useState } from "react";
import { View } from "react-native";
import { EdgeInsets, SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { useActiveSessionStore } from "@/sessions/useActiveSessionStore";
import { useAuthStore } from "@/auth/useAuthStore";
import { EmailVerificationBanner } from "@/auth/EmailVerificationBanner";
import { WorkoutInProgressBanner } from "./WorkoutInProgressBanner";

const DeviceInsetsContext = createContext<EdgeInsets | null>(null);

/**
 * The real device insets, even under TopBanners (which hands its children a top inset of 0 because
 * the banners already sit under the status bar). Full-screen modals cover the banners, so they
 * must use this instead of useSafeAreaInsets().
 */
export function useDeviceInsets(): EdgeInsets {
  const insets = useSafeAreaInsets();
  return useContext(DeviceInsetsContext) ?? insets;
}

/**
 * Stacks the app-wide banners (session in progress, e-mail to confirm) in the layout flow, above
 * the tabs. They used to float with position:absolute exactly where every screen draws its title,
 * so they covered headers and header buttons. Here they push the screens down instead, and the
 * screens get a top inset of 0 so they don't add the status bar height a second time.
 */
export function TopBanners({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { tokens } = useTheme();
  const sessionId = useActiveSessionStore((s) => s.sessionId);
  const viewing = useActiveSessionStore((s) => s.viewing);
  const emailVerified = useAuthStore((s) => s.user?.emailVerified);
  const [emailDismissed, setEmailDismissed] = useState(false);

  const showSession = !!sessionId && !viewing;
  // undefined = user not loaded yet (offline start) or an older backend: show nothing.
  const showEmail = emailVerified === false && !emailDismissed;

  if (!showSession && !showEmail) {
    return <>{children}</>;
  }

  return (
    <DeviceInsetsContext.Provider value={insets}>
      <View style={{ flex: 1, backgroundColor: tokens.background }}>
        <View
          style={{
            paddingTop: insets.top + spacing.xs,
            paddingHorizontal: spacing.md,
            paddingBottom: spacing.xs,
            gap: spacing.sm,
            zIndex: 10,
          }}>
          {showSession && <WorkoutInProgressBanner />}
          {showEmail && <EmailVerificationBanner onDismiss={() => setEmailDismissed(true)} />}
        </View>
        <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
          <View style={{ flex: 1 }}>{children}</View>
        </SafeAreaInsetsContext.Provider>
      </View>
    </DeviceInsetsContext.Provider>
  );
}
