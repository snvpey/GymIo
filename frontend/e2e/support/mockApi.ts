import type { Page, Route } from "@playwright/test";
import { API_URL, TOKEN_STORAGE_KEY } from "./env";

/**
 * GYM-194: a fake backend for the screen-size captures. The visual checks only need the screens to
 * render with realistic data, so they run without Spring Boot, PostgreSQL or Redis: every API call
 * is answered here, in Playwright, before it leaves the browser.
 *
 * The account looks like a real new user: profile filled in, no workout done yet, so the Home
 * screen shows the "Pour commencer" card and the empty states. Unknown GETs answer an empty page,
 * which every list screen handles.
 */

const NOW = "2026-12-17T09:00:00Z";

export const MOCK_USER = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "alexis@gymio.test",
  displayName: "snvpey",
  role: "USER",
  phoneNumber: null,
  phoneVerified: false,
  socialLogin: true,
  profileComplete: true,
};

export const MOCK_PROFILE = {
  id: MOCK_USER.id,
  email: MOCK_USER.email,
  displayName: MOCK_USER.displayName,
  firstName: "Alexis",
  lastName: "Hummel",
  birthDate: "2005-04-18",
  sex: "MALE",
  declaredLevel: "INTERMEDIATE",
  calculatedLevel: null,
  latestWeightKg: 74.5,
  latestHeightCm: 180,
  avatarUrl: null,
};

const POLICY_VERSION = "2026-11";

const CONSENTS = [
  { consentType: "TERMS_AND_CONDITIONS", granted: true, grantedAt: NOW, revokedAt: null, policyVersion: POLICY_VERSION },
  { consentType: "BODY_DATA", granted: true, grantedAt: NOW, revokedAt: null, policyVersion: POLICY_VERSION },
];

const emptyPage = { content: [], number: 0, size: 20, totalElements: 0, totalPages: 0, last: true, first: true, empty: true };

const BODY_MEASUREMENTS = {
  ...emptyPage,
  content: [{ id: "m1", weightKg: 74.5, heightCm: 180, measuredAt: NOW }],
  totalElements: 1,
  totalPages: 1,
  empty: false,
};

/** GET answers, matched on the path (query string ignored). First match wins. */
const GET_ROUTES: [RegExp, unknown][] = [
  [/^\/auth\/me$/, MOCK_USER],
  [/^\/auth\/google\/config$/, { clientId: null }],
  [/^\/users\/me$/, MOCK_PROFILE],
  [/^\/users\/me\/body-measurements$/, BODY_MEASUREMENTS],
  [/^\/users\/me\/physical-constraints$/, { consentGranted: false, bodyAreas: [], availableBodyAreas: [] }],
  [
    /^\/users\/me\/public-profile$/,
    { publicProfile: false, showSessions: true, showRecords: true, showMuscles: true, shareSessionsByDefault: true },
  ],
  [/^\/privacy\/consents$/, CONSENTS],
  [/^\/privacy\/policy-version$/, { currentPolicyVersion: POLICY_VERSION }],
  [/^\/workout-sessions\/current$/, null],
  [/^\/workout-sessions\/streak$/, { currentStreakDays: 0, longestStreakDays: 0 }],
  [/^\/workout-sessions\/frequency$/, { thisWeekCount: 0, thisMonthCount: 0, thisYearCount: 0, averagePerWeek: 0 }],
  [/^\/workout-sessions\/calendar\/summary$/, { sessionsCount: 0, totalDurationMinutes: 0, activeWeeksCount: 0 }],
  [/^\/workout-sessions\/calendar(\/day)?$/, []],
  [/^\/achievements\/summary$/, { totalUnlocked: 0, totalCount: 24, unlockedCountByTier: {}, highestUnlockedPerCategory: [] }],
  [/^\/achievements$/, []],
  [/^\/social\/feed$/, { content: [], number: 0, last: true, totalElements: 0 }],
  [/^\/statistics\/calories$/, { totalCalories: null, days: [] }],
  [/^\/(programs|muscles|statistics\/muscles|performance\/exercises\/levels|performance\/exercises|performance\/records\/top)$/, []],
  [/^\/social\/(followers|following|follow-requests|blocks)$/, []],
  [/^\/exercises\/by-codes$/, []],
  [/^\/(workout-sessions|workouts|exercises)$/, emptyPage],
];

function json(route: Route, status: number, body: unknown, cors: Record<string, string>) {
  return route.fulfill({
    status,
    headers: { ...cors, "content-type": "application/json" },
    body: body === undefined ? "" : JSON.stringify(body),
  });
}

/** Answers every API call of `page` from the fixtures above. Logs the GETs it does not know. */
export async function installMockApi(page: Page, options: { onUnknown?: (path: string) => void } = {}): Promise<void> {
  await page.route(`${API_URL}/**`, async (route) => {
    const request = route.request();
    const headers = request.headers();
    const cors = {
      "access-control-allow-origin": headers["origin"] ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "access-control-allow-headers": headers["access-control-request-headers"] ?? "authorization,content-type",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });

    const path = new URL(request.url()).pathname.replace(new URL(API_URL).pathname, "");
    if (request.method() === "GET") {
      const match = GET_ROUTES.find(([pattern]) => pattern.test(path));
      if (match) return json(route, 200, match[1], cors);
      options.onUnknown?.(path);
      return json(route, 200, emptyPage, cors);
    }
    // Writes: the profile update echoes the new profile, the rest succeeds with no content.
    if (request.method() === "PUT" && path === "/users/me") {
      return json(route, 200, { ...MOCK_PROFILE, ...(request.postDataJSON() as object) }, cors);
    }
    return route.fulfill({ status: 204, headers: cors });
  });
}

/** Opens the app already signed in, past the language, terms and permissions screens. */
export async function signInWithMockApi(page: Page, options: { language?: string } = {}): Promise<void> {
  await page.addInitScript(
    ({ tokenKey, user, language }) => {
      window.localStorage.setItem(tokenKey, "mock-token");
      window.localStorage.setItem("gymio.auth.user", JSON.stringify(user));
      window.localStorage.setItem("gymio.language", language);
      window.localStorage.setItem(
        "gymio.permissionsIntro.v1",
        JSON.stringify({ done: true, health: "skipped", photos: "skipped", camera: "skipped" }),
      );
    },
    { tokenKey: TOKEN_STORAGE_KEY, user: MOCK_USER, language: options.language ?? "fr-FR" },
  );
}
