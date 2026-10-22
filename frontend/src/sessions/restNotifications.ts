import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import i18n from "@/i18n";

/**
 * Local (on-device) notification for the end of a rest timer (BESOIN section 27, KAN-61).
 * Scheduled with an absolute DATE trigger so it fires even if the app is in the background or
 * has been killed in the meantime - the OS owns the alarm, not a JS setTimeout. No push server,
 * no backend involved: the rest timer is pure frontend (ARCHITECTURE section 11).
 *
 * Web gets a no-op twin (restNotifications.web.ts): expo-notifications can't schedule there.
 */

const ANDROID_CHANNEL_ID = "rest-timer";

let configured = false;
let permissionGranted: boolean | null = null;

function configureOnce(): void {
  if (configured) return;
  configured = true;
  // When the app is in the foreground the in-app rest card already shows the countdown, but the
  // banner + sound is still the clearest "go" signal, so it's shown there too.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: i18n.t("session.restTimerChannelName"),
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    }).catch(() => undefined);
  }
}

async function ensurePermission(): Promise<boolean> {
  if (permissionGranted !== null) return permissionGranted;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
      permissionGranted = true;
    } else if (current.canAskAgain) {
      const requested = await Notifications.requestPermissionsAsync();
      permissionGranted = requested.granted;
    } else {
      permissionGranted = false;
    }
  } catch {
    permissionGranted = false;
  }
  return permissionGranted;
}

/** Returns the scheduled notification id, or null if notifications are refused/unavailable. */
export async function scheduleRestEndNotification(endsAt: number, title: string, body: string): Promise<string | null> {
  configureOnce();
  if (!(await ensurePermission())) return null;
  try {
    return await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: endsAt,
        channelId: ANDROID_CHANNEL_ID,
      },
    });
  } catch {
    return null;
  }
}

export async function cancelRestEndNotification(id: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // Already delivered or never scheduled - nothing to undo.
  }
}
