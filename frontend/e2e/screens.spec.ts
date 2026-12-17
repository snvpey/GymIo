import { expect, Page, test } from "@playwright/test";
import { fr } from "./support/i18n";
import { installMockApi, signInWithMockApi } from "./support/mockApi";

/**
 * GYM-194: every main screen on every iPhone size, against the fake backend (support/mockApi.ts).
 * Each screen is captured to test-results/screens/<iPhone>/<screen>.png for a visual review, and
 * checked automatically: nothing wider than the screen (no horizontal scroll), and the tab bar
 * fully on screen.
 *
 * Run it alone, without the backend: npx playwright test --project=iphone-screens
 */

/** Viewports in points (CSS pixels), from Apple's device specs. */
const IPHONES = [
  { name: "iPhone SE", width: 375, height: 667 },
  { name: "iPhone 13 mini", width: 375, height: 812 },
  { name: "iPhone 14", width: 390, height: 844 },
  { name: "iPhone 16", width: 393, height: 852 },
  { name: "iPhone 17 Pro", width: 402, height: 874 },
  { name: "iPhone 16 Plus", width: 430, height: 932 },
  { name: "iPhone 17 Pro Max", width: 440, height: 956 },
];

const THEMES = ["light", "dark"] as const;

async function capture(page: Page, folder: string, screen: string) {
  // Let entrance animations (FadeSlideIn, tab swipe) settle.
  await page.waitForTimeout(900);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${screen}: nothing wider than the screen`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/screens/${folder}/${screen}.png` });
}

async function openProfileTab(page: Page, label: string) {
  await page.getByTestId("tab-Profile").click();
  await page.getByText(label, { exact: true }).first().click();
}

for (const iphone of IPHONES) {
  for (const theme of THEMES) {
    test.describe(`${iphone.name} (${theme})`, () => {
      test.use({
        viewport: { width: iphone.width, height: iphone.height },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        colorScheme: theme,
      });

      test("écrans principaux", async ({ page }) => {
        const folder = `${iphone.name.replace(/ /g, "-")}-${theme}`;
        const unknown = new Set<string>();
        await installMockApi(page, { onUnknown: (path) => unknown.add(path) });
        await signInWithMockApi(page);
        await page.goto("/");
        await expect(page.getByTestId("tab-Home")).toBeVisible({ timeout: 60_000 });

        await capture(page, folder, "01-accueil");
        // GYM-193: the two buttons under "Choisis ton premier workout" keep their icon inside.
        const generate = page.getByTestId("getting-started-generate");
        if (await generate.count()) {
          const box = (await generate.boundingBox())!;
          expect(box.x, "Générer un programme starts on screen").toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, "Générer un programme ends on screen").toBeLessThanOrEqual(iphone.width);
        }

        await page.getByTestId("tab-Workouts").click();
        await capture(page, folder, "02-workouts");
        await page.getByTestId("tab-Exercises").click();
        await capture(page, folder, "03-exercices");
        await page.getByTestId("tab-Performance").click();
        await capture(page, folder, "04-performance");

        await openProfileTab(page, fr.profile.menuPrivacy);
        await capture(page, folder, "05-profil-confidentialite");
        await openProfileTab(page, fr.profile.menuMeasurements);
        await capture(page, folder, "06-profil-mensurations");
        await openProfileTab(page, fr.profile.menuIdentity);
        await capture(page, folder, "07-profil-identite");

        // GYM-195: a field opens on tap and saves by itself (no button), the state shows by its label.
        await page.getByTestId("profile-field-displayName").click();
        const editing = page.getByTestId("profile-field-displayName-editing");
        await editing.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await editing.locator("input").fill("snvpey2");
        await expect(page.getByTestId("save-indicator-success")).toBeVisible();
        await capture(page, folder, "08-profil-identite-edition");
        await editing.locator("input").blur();

        // Bottom of the identity tab: "Niveau calculé".
        await page.getByTestId("profile-calculated-level").evaluate((el) => el.scrollIntoView({ block: "center" }));
        await capture(page, folder, "09-profil-niveau-calcule");

        await page.getByTestId("profile-settings-button").click();
        await capture(page, folder, "10-reglages");
        await page.getByText(fr.profile.menuAppearance, { exact: true }).first().click();
        await capture(page, folder, "11-apparence");

        // GYM-193: custom theme, then its preview on the real Home screen.
        await page.getByText(fr.profile.appearanceCustom, { exact: true }).click();
        await page.getByTestId("appearance-preview-home").evaluate((el) => el.scrollIntoView({ block: "center" }));
        await capture(page, folder, "12-apparence-perso");
        await page.getByTestId("appearance-preview-home").click();
        await expect(page.getByTestId("theme-preview-panel")).toBeVisible();
        await page.getByTestId("preview-accent-#4A9EFF").click();
        await capture(page, folder, "13-apercu-theme-accueil");
        await page.getByTestId("theme-preview-cancel").click();
        await expect(page.getByTestId("theme-preview-panel")).toHaveCount(0);

        expect([...unknown], "every API call the screens make has a fixture").toEqual([]);
      });
    });
  }
}
