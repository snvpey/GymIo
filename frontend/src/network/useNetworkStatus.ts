import { useEffect, useState } from "react";
import NetInfo, { NetInfoState } from "@react-native-community/netinfo";

/**
 * "Offline" means the device has no usable internet path - NetInfo's `isConnected` alone isn't
 * enough (a phone can be "connected" to Wi-Fi with no actual internet, e.g. a gym's captive
 * portal), so this also checks `isInternetReachable`. That flag is `null` for a moment right
 * after the listener attaches (NetInfo hasn't finished its reachability probe yet) - treated as
 * "not offline" rather than flashing the banner on every screen mount before the real state
 * arrives.
 */
function isOffline(state: NetInfoState): boolean {
  if (state.isConnected === false) return true;
  return state.isInternetReachable === false;
}

/** Live online/offline status, plus a subscribable event for "we just came back online" (used to
 * trigger the offline set-log queue flush - see offlineSetQueue.ts). */
export function useNetworkStatus() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setOffline(isOffline(state));
    });
    return unsubscribe;
  }, []);

  return { isOffline: offline };
}

type ReconnectListener = () => void;
const reconnectListeners = new Set<ReconnectListener>();
let wasOffline = false;
let netInfoSubscribed = false;

/**
 * Fires `listener` every time connectivity transitions from offline -> online, independent of
 * any component's render cycle - this is what the offline queue's flush manager subscribes to
 * (see useOfflineSyncManager in offlineSetQueue.ts), since it needs to run even if no screen
 * using useNetworkStatus above happens to be mounted at that exact moment.
 */
export function onReconnect(listener: ReconnectListener): () => void {
  if (!netInfoSubscribed) {
    netInfoSubscribed = true;
    NetInfo.addEventListener((state) => {
      const offline = isOffline(state);
      if (wasOffline && !offline) {
        reconnectListeners.forEach((l) => l());
      }
      wasOffline = offline;
    });
  }
  reconnectListeners.add(listener);
  return () => reconnectListeners.delete(listener);
}
