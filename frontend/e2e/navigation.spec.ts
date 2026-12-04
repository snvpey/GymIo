import type { Page } from "@playwright/test";
import { expect, fr, openAppAs, tab, test, text } from "./support/fixtures";

/** The floating tab bar must sit fully inside the viewport, horizontally centered. */
async function expectTabBarOnScreen(page: Page) {
  // Let the page swipe animation settle: the drift showed up once it had ended.
  await page.waitForTimeout(1500);
  const bar = page.getByTestId("tab-Home").locator("..");
  await expect(bar).toBeVisible();
  const box = (await bar.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x, "tab bar starts inside the screen").toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, "tab bar ends inside the screen").toBeLessThanOrEqual(viewport.width);
  expect(Math.abs(box.x - (viewport.width - box.width - box.x)), "tab bar is centered").toBeLessThanOrEqual(2);
}

test.describe("Navigation", () => {
  // GYM-126: on web, the tab view's overflow-hidden root got scrolled sideways by the browser
  // after a few taps, which pushed the tab bar (and every page) off to the side.
  test("la barre d'onglets reste à l'écran après une séance ouverte puis quittée", async ({ page, user, workout }) => {
    await openAppAs(page, user);
    await expectTabBarOnScreen(page);

    await tab(page, "Workouts").click();
    await expect(text(page, workout.name)).toBeVisible();
    // GYM-150: the row opens the workout sheet, "Commencer" is there.
    await text(page, workout.name).click();
    await text(page, fr.workouts.startSession).click();
    await expect(page.getByTestId("session-minimize")).toBeVisible();
    await expect(page.getByTestId("tab-Home"), "hidden during a live session").toHaveCount(0);

    // Minimise: leaves the session screen, the session keeps running (banner).
    await page.getByTestId("session-minimize").click();
    await expect(text(page, workout.name)).toBeVisible();
    await expectTabBarOnScreen(page);

    for (const name of ["Home", "Exercises", "Performance", "Profile", "Workouts"] as const) {
      await tab(page, name).click();
      await expectTabBarOnScreen(page);
    }
  });
});
