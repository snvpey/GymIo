import React, { useState } from "react";
import { View } from "react-native";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "@/i18n";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { RootNavigator } from "@/RootNavigator";
import { SPLASH_HOLD_MS, SplashScreen } from "@/splash/SplashScreen";
import { FadeSlideIn } from "@/components/FadeSlideIn";
import { OfflineBanner } from "@/components/OfflineBanner";
import { WarpProvider, WarpStage } from "@/components/motion/Warp";
import { GlobalFetchBar } from "@/components/motion/GlobalFetchBar";
import { useOfflineSyncManager } from "@/sessions/offlineSetQueue";
import { installWebAppShell } from "@/web/appShell";

// Web: app-like page behaviour and the portrait column on large landscape screens.
installWebAppShell();

// gcTime must be at least as long as the persister's maxAge below, or React Query garbage-collects
// a query from memory before it ever gets persisted to disk (the default 5 minutes is far too
// short here - the whole point is surviving the app being closed for a while, e.g. overnight).
const ONE_WEEK_MS = 1000 * 60 * 60 * 24 * 7;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: ONE_WEEK_MS,
    },
  },
});

const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "gymio.queryCache.v1",
});

// Only reference/stable-ish data gets written to disk ("stocke aussi les exercices localement"):
// the exercise catalog, muscle list, workout templates, and a session's own detail (so an active
// or just-finished session is still viewable if the app is reopened offline). Deliberately
// excludes one-off, high-cardinality, or truly live queries - a name/muscle-filtered exercise
// search, the profile, performance stats - which would either bloat storage with results that are
// rarely revisited or show stale numbers offline where staleness actually matters.
const PERSISTED_QUERY_KEY_PREFIXES = new Set(["muscles", "exercises-all", "exercise", "workout", "session"]);

function App() {
  const [showSplash, setShowSplash] = useState(true);
  useOfflineSyncManager(queryClient);

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister: asyncStoragePersister,
          maxAge: ONE_WEEK_MS,
          dehydrateOptions: {
            shouldDehydrateQuery: (query) => {
              const [firstKey] = query.queryKey;
              return typeof firstKey === "string" && PERSISTED_QUERY_KEY_PREFIXES.has(firstKey);
            },
          },
        }}>
        <ThemeProvider>
          <StatusBar style="auto" />
          {/* RootNavigator is mounted underneath the splash from the very start, instead of only
              after the splash disappears, but its own rise now starts in sync with the splash's
              exit (startDelay={SPLASH_HOLD_MS}) instead of finishing while it's still fully hidden
              behind it - the two read as one continuous motion: the splash lifts up and out while
              Home rises into place from below it (item 16), rather than an already-settled screen
              just being uncovered. */}
          {/* WarpProvider: overlays (search palette, avatar picker) tip the app back in
              perspective while they are open - WarpStage is the part that gets pushed away. */}
          <WarpProvider>
            <View style={{ flex: 1, backgroundColor: "#000" }}>
              <WarpStage>
                <FadeSlideIn distance={90} duration={620} startDelay={SPLASH_HOLD_MS} style={{ flex: 1 }}>
                  <RootNavigator />
                </FadeSlideIn>
              </WarpStage>
              {showSplash && <SplashScreen onFinished={() => setShowSplash(false)} />}
            </View>
            {/* Loader between pages: thin progress bar while the backend is being waited on. */}
            <GlobalFetchBar />
            {/* Rendered last, outside the splash/navigator tree, so it's visible above whichever
                screen is on top no matter where the user navigated to when connectivity drops. */}
            <OfflineBanner />
          </WarpProvider>
        </ThemeProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}

export default App;
