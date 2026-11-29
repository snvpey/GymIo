import { Linking, Platform } from "react-native";

/**
 * A link opened from a GymIo e-mail: /verify-email?token=... or /reset-password?token=...
 * In the iOS app it arrives as a deep link: gymio://app/verify-email?token=...
 */
export interface AccountLink {
  kind: "verify-email" | "reset-password";
  token: string;
}

/**
 * Reads one query parameter by hand: React Native's URL / URLSearchParams polyfills are
 * incomplete, so they are not used here.
 */
function queryParam(search: string, name: string): string | null {
  const query = search.startsWith("?") ? search.slice(1) : search;
  for (const pair of query.split("&")) {
    const [key, ...rest] = pair.split("=");
    if (key === name && rest.length > 0) {
      const value = decodeURIComponent(rest.join("=").replace(/\+/g, " "));
      return value === "" ? null : value;
    }
  }
  return null;
}

/** Pure parser, separated from window access so it can be unit tested. */
export function parseAccountLink(pathname: string, search: string): AccountLink | null {
  const path = pathname.replace(/\/+$/, "");
  const token = queryParam(search, "token");
  if (!token) return null;
  if (path === "/verify-email") return { kind: "verify-email", token };
  if (path === "/reset-password") return { kind: "reset-password", token };
  return null;
}

/**
 * Parses a full URL: gymio://app/verify-email?token=..., gymio://verify-email?token=... (no
 * host) or an https link with the same path. Anything else gives null.
 */
export function parseAccountUrl(url: string | null | undefined): AccountLink | null {
  if (!url) return null;
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)([^?#]*)(\?[^#]*)?/i.exec(url.trim());
  if (!match) return null;
  const [, host, path, search = ""] = match;
  const isCustomScheme = !/^https?:/i.test(url.trim());
  // gymio://verify-email?token=... : the "host" is really the first path segment.
  const pathname = path || (isCustomScheme ? `/${host}` : "/");
  return parseAccountLink(pathname, search);
}

/** Reads the current URL on web. Always null on native: see subscribeToAccountLinks. */
export function readAccountLink(): AccountLink | null {
  if (Platform.OS !== "web" || typeof window === "undefined" || !window.location) return null;
  return parseAccountLink(window.location.pathname, window.location.search);
}

/**
 * Native: calls onLink with the e-mail link that opened the app (cold start) and with any link
 * opened while it runs. Returns the unsubscribe function.
 */
export function subscribeToAccountLinks(onLink: (link: AccountLink) => void): () => void {
  if (Platform.OS === "web") return () => undefined;
  let active = true;
  Linking.getInitialURL()
    .then((url) => {
      const link = parseAccountUrl(url);
      if (active && link) onLink(link);
    })
    .catch(() => undefined);
  const subscription = Linking.addEventListener("url", ({ url }) => {
    const link = parseAccountUrl(url);
    if (link) onLink(link);
  });
  return () => {
    active = false;
    subscription.remove();
  };
}

/** Drops the token from the address bar once handled, so a refresh does not replay it. */
export function clearAccountLink(): void {
  if (Platform.OS !== "web" || typeof window === "undefined" || !window.history) return;
  window.history.replaceState(null, "", "/");
}
