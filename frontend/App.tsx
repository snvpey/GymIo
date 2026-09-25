import React, { useState } from "react";
import { View } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { RootNavigator } from "@/RootNavigator";
import { SplashScreen } from "@/splash/SplashScreen";
import { FadeSlideIn } from "@/components/FadeSlideIn";

const queryClient = new QueryClient();

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <StatusBar style="auto" />
          {/* RootNavigator is mounted (and finishes its own entrance animation) underneath the
              splash from the very start, instead of only after the splash disappears - the splash
              fading/sliding away then reveals already-settled content instead of a blank gap
              followed by a second, separate fade-in (item 4: smoother splash -> app handoff). */}
          <View style={{ flex: 1 }}>
            <FadeSlideIn distance={24} style={{ flex: 1 }}>
              <RootNavigator />
            </FadeSlideIn>
            {showSplash && <SplashScreen onFinished={() => setShowSplash(false)} />}
          </View>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
