/**
 * Web build: expo-notifications can't schedule local notifications in the browser, so the rest
 * timer there relies on the in-app countdown card only (see restNotifications.ts).
 */
export async function scheduleRestEndNotification(_endsAt: number, _title: string, _body: string): Promise<string | null> {
  return null;
}

export async function cancelRestEndNotification(_id: string): Promise<void> {
  // Nothing was scheduled.
}
