import { expect, Page, test as base } from "@playwright/test";
import { CatalogExercise, GymioApi, TestUser, uniqueSuffix } from "./api";
import { installCorsBridge } from "./corsBridge";
import { TOKEN_STORAGE_KEY } from "./env";
import { fr } from "./i18n";

interface SeededWorkout {
  id: string;
  name: string;
  exercises: CatalogExercise[];
}

interface Fixtures {
  api: GymioApi;
  /** A fresh user created through the API (terms accepted). */
  user: TestUser;
  /** `api` authenticated as `user`. */
  userApi: GymioApi;
  /** A 2-exercise workout owned by `user`. */
  workout: SeededWorkout;
}

export const test = base.extend<Fixtures>({
  page: async ({ page }, use) => {
    await installCorsBridge(page);
    await use(page);
  },
  api: async ({ request }, use) => {
    await use(new GymioApi(request));
  },
  user: async ({ api }, use) => {
    await use(await api.createUser());
  },
  userApi: async ({ api, user }, use) => {
    await use(api.withToken(user.token));
  },
  workout: async ({ userApi }, use) => {
    const exercises = await userApi.findWeightedRepsExercises(2);
    const created = await userApi.createWorkout(`E2E ${uniqueSuffix()}`, exercises);
    await use({ id: created.id, name: created.name, exercises });
  },
});

export { expect };

/** Opens the app already signed in as `user` (token injected before the bundle boots). */
export async function openAppAs(page: Page, user: TestUser): Promise<void> {
  await page.addInitScript(
    ([key, token]) => {
      window.localStorage.setItem(key, token);
    },
    [TOKEN_STORAGE_KEY, user.token] as const,
  );
  await page.goto("/");
  await expect(tab(page, "Home")).toBeVisible();
}

/** Bottom tab bar entry (FloatingTabBar testID `tab-<RouteName>`). */
export function tab(page: Page, routeName: "Home" | "Workouts" | "Exercises" | "Performance" | "Profile") {
  return page.getByTestId(`tab-${routeName}`);
}

/**
 * Opens a root tab and waits until it is really the selected one. A tap sent while the app is
 * still settling after launch is sometimes lost (seen about once per full run), so it retries.
 */
export async function openTab(page: Page, routeName: "Home" | "Workouts" | "Exercises" | "Performance" | "Profile") {
  await expect(async () => {
    await tab(page, routeName).click();
    await expect(tab(page, routeName)).toHaveAttribute("aria-selected", "true", { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** Visible text, exact match - RN-web renders Pressable/Text as plain divs, not ARIA buttons. */
export function text(page: Page, value: string) {
  return page.getByText(value, { exact: true });
}

export { fr };
