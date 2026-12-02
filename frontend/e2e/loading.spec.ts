import type { Page, Route } from "@playwright/test";
import { expect, fr, openAppAs, tab, test, text } from "./support/fixtures";

const WORKOUT_LIST = /\/api\/workouts(\?.*)?$/;

/** Holds every GET on the workouts list until `release()` is called (then lets it through). */
async function holdWorkoutList(page: Page) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(WORKOUT_LIST, async (route: Route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await released;
    await route.fallback();
  });
  return release;
}

test.describe("Chargements", () => {
  // GYM-123: a slow first load shows the screen's skeleton, never a blank screen or a spinner.
  test("la liste des workouts montre un squelette puis le contenu", async ({ page, user, workout }) => {
    const release = await holdWorkoutList(page);
    await openAppAs(page, user);
    await tab(page, "Workouts").click();

    await expect(page.getByTestId("loading-skeleton")).toBeVisible();
    await expect(page.getByTestId("skeleton-block").first()).toBeVisible();

    release();
    await expect(text(page, workout.name)).toBeVisible();
    await expect(page.getByTestId("loading-skeleton")).toHaveCount(0);
  });

  test("un échec de chargement affiche une erreur avec Réessayer, qui recharge", async ({ page, user, workout }) => {
    let failing = true;
    await page.route(WORKOUT_LIST, async (route: Route) => {
      if (route.request().method() !== "GET" || !failing) return route.fallback();
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({ title: "boom" }),
      });
    });
    await openAppAs(page, user);
    await tab(page, "Workouts").click();

    // React Query retries 3 times before giving up (about 7 s).
    await expect(page.getByTestId("loading-error")).toBeVisible({ timeout: 30_000 });
    failing = false;
    await text(page, fr.common.retry).click();
    await expect(text(page, workout.name)).toBeVisible();
  });

  test("avec « réduire les animations », le squelette reste immobile", async ({ page, user }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await holdWorkoutList(page);
    await openAppAs(page, user);
    await tab(page, "Workouts").click();

    const block = page.getByTestId("skeleton-block").first();
    await expect(block).toBeVisible();
    const opacities = new Set<string>();
    for (let i = 0; i < 5; i += 1) {
      opacities.add(await block.evaluate((el) => getComputedStyle(el).opacity));
      await page.waitForTimeout(250);
    }
    expect([...opacities]).toEqual(["0.6"]);
  });
});
