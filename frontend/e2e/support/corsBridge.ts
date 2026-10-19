import type { Page, Request } from "@playwright/test";
import { API_URL } from "./env";

/**
 * The web build runs on http://localhost:8081 and calls the API on another
 * origin (http://localhost:8080). The backend has no CORS configuration (it
 * only serves the mobile app, where CORS does not exist), so the browser would
 * block every call. Rather than opening CORS on the backend for a test-only
 * target, Playwright relays API calls itself: route.fetch() runs outside the
 * browser (no CORS), and the response is handed back with permissive CORS
 * headers. Preflight OPTIONS requests are answered locally.
 */
export async function installCorsBridge(page: Page): Promise<void> {
  await page.route(`${API_URL}/**`, async (route) => {
    const request = route.request();
    const cors = corsHeaders(request);

    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }

    try {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), ...cors } });
    } catch {
      // Backend unreachable: surface it to the app as a network error, like the real browser would.
      await route.abort("connectionrefused");
    }
  });
}

function corsHeaders(request: Request): Record<string, string> {
  const headers = request.headers();
  return {
    "access-control-allow-origin": headers["origin"] ?? "*",
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": headers["access-control-request-headers"] ?? "authorization,content-type",
    "access-control-expose-headers": "*",
  };
}
