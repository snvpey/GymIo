import { Platform } from "react-native";

/** Same value as scripts/pwa-postexport.mjs. Zoom is off, like in the native app. */
export const APP_VIEWPORT =
  "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";

const STYLESHEET_HREF = "/app-shell.css";

/**
 * Web only. The production build already links public/app-shell.css and sets the viewport in
 * index.html (pwa-postexport.mjs); this does the same at runtime so `expo start --web` behaves
 * like the deployed app. Safe to call several times.
 */
export function installWebAppShell(): void {
  if (Platform.OS !== "web" || typeof document === "undefined") return;

  if (!document.querySelector(`link[href="${STYLESHEET_HREF}"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = STYLESHEET_HREF;
    document.head.appendChild(link);
  }

  let viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!viewport) {
    viewport = document.createElement("meta");
    viewport.name = "viewport";
    document.head.appendChild(viewport);
  }
  if (viewport.content !== APP_VIEWPORT) {
    viewport.content = APP_VIEWPORT;
  }
}
