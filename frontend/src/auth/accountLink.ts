import { Platform } from "react-native";

/** A link opened from a GymIo e-mail: /verify-email?token=... or /reset-password?token=... */
export interface AccountLink {
  kind: "verify-email" | "reset-password";
  token: string;
}

/** Pure parser, separated from window access so it can be unit tested. */
export function parseAccountLink(pathname: string, search: string): AccountLink | null {
  const path = pathname.replace(/\/+$/, "");
  const token = new URLSearchParams(search).get("token");
  if (!token) return null;
  if (path === "/verify-email") return { kind: "verify-email", token };
  if (path === "/reset-password") return { kind: "reset-password", token };
  return null;
}

/** Reads the current URL on web. Always null on native, where the links open the web app. */
export function readAccountLink(): AccountLink | null {
  if (Platform.OS !== "web" || typeof window === "undefined" || !window.location) return null;
  return parseAccountLink(window.location.pathname, window.location.search);
}

/** Drops the token from the address bar once handled, so a refresh does not replay it. */
export function clearAccountLink(): void {
  if (Platform.OS !== "web" || typeof window === "undefined" || !window.history) return;
  window.history.replaceState(null, "", "/");
}
