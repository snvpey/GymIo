import React, { useState } from "react";
import { View } from "react-native";
import { QueryClient, defaultShouldDehydrateQuery } from "@tanstack/react-query";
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
import { warmUpBackend } from "@/services/apiClient";
import { BUNDLED_MUSCLES, hydrateLocalCatalog } from "@/exercises/localCatalog";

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

// GYM-198: the muscle list ships with the app (data/exerciseCatalog.json). Every ["muscles"] query
// starts from it and still refreshes from the backend (initialDataUpdatedAt 0 = stale at once).
// Query defaults survive queryClient.clear() on sign-out, unlike cached data.
queryClient.setQueryDefaults(["muscles"], { initialData: BUNDLED_MUSCLES, initialDataUpdatedAt: 0 });

const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "gymio.queryCache.v1",
});

// Written to disk so a cold start paints from the last known values instead of a loader, then
// refreshes in the background (speed over freshness, like a home "snapshot"):
// - reference data: exercise catalog, muscle list, workout templates, a session's own detail
//   (an active or just-finished session stays viewable offline);
// - what gates or fills the first screen: consents + policy version (TermsGate used to show the
//   loader on every launch until both answered), profile, and the Home cards.
// Still excluded: one-off, high-cardinality queries (a name/muscle-filtered exercise search).
// Everything is cleared on sign-out (RootNavigator), so nothing leaks to the next account.
const PERSISTED_QUERY_KEY_PREFIXES = new Set([
  "muscles",
  "exercises-all",
  "exercise",
  "workout",
  "workouts",
  "session",
  "consents",
  "policyVersion",
  "profile",
  "muscle-statistics",
  "top-records",
  "streak",
  "home-activity-window",
]);

// The free Render backend falls asleep after 15 minutes and takes up to a minute to wake up. Ping
// it as soon as the app starts, so it is awake by the time the first real request goes out
// (sign-in, the Home refresh...) instead of that request paying for the wake-up.
warmUpBackend();
// GYM-198: the exercise catalog and the user's own exercises saved by the last sync.
void hydrateLocalCatalog();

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
            // defaultShouldDehydrateQuery keeps only successful queries: a pending one would be saved
            // with its promise, which JSON turns into {} and makes the next restore throw
            // ("undefined is not a function" in persistQueryClientRestore).
            shouldDehydrateQuery: (query) => {
              const [firstKey] = query.queryKey;
              return (
                defaultShouldDehydrateQuery(query) &&
                typeof firstKey === "string" &&
                PERSISTED_QUERY_KEY_PREFIXES.has(firstKey)
              );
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
