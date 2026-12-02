import type { Page } from "@playwright/test";
import { expect, fr, openAppAs, tab, test, text } from "./support/fixtures";

/**
 * Texts closer than 16 px to the left or right edge of their card (or of the screen). Pills and
 * chips (painted boxes narrower than 120 px) keep their own tighter inner padding and are skipped.
 */
async function textsTooCloseToAnEdge(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const viewportWidth = window.innerWidth;
    const offenders: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const value = (node.textContent ?? "").trim();
      if (!/[A-Za-zÀ-ÿ0-9]/.test(value)) continue; // icon glyphs
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      // Only what is on this tab: the other tab pages sit off screen, left and right.
      if (rect.width === 0 || rect.right <= 0 || rect.left >= viewportWidth || rect.top > window.innerHeight * 3) continue;
      let edges = { left: 0, right: viewportWidth };
      let skip = false;
      for (let el = node.parentElement; el && el !== document.body; el = el.parentElement) {
        const style = getComputedStyle(el);
        const painted = style.backgroundColor !== "rgba(0, 0, 0, 0)" || parseFloat(style.borderLeftWidth) > 0;
        const box = el.getBoundingClientRect();
        if (!painted || box.width >= viewportWidth - 1) continue;
        if (box.width < 120) skip = true;
        edges = { left: box.left, right: box.right };
        break;
      }
      if (skip) continue;
      // A wrapped line's trailing space can hang past the text box: clamp to the box.
      const textBox = node.parentElement!.getBoundingClientRect();
      const gap = Math.min(rect.left - edges.left, edges.right - Math.min(rect.right, textBox.right));
      if (gap < 15.5) offenders.push(`${value.slice(0, 30)} (${Math.round(gap)} px)`);
    }
    return offenders;
  });
}

test.describe("Profil", () => {
  // GYM-127: the confirmation badge was centered on the whole (long) profile page, so after a
  // scroll it showed up out of view instead of in the middle of the screen.
  test("la validation d'un consentement s'affiche au centre de l'écran", async ({ page, user }) => {
    await openAppAs(page, user);
    await tab(page, "Profile").click();
    await expect(text(page, fr.privacy.consentsTitle)).toBeVisible();

    const firstSwitch = page.getByRole("switch").first();
    await firstSwitch.scrollIntoViewIfNeeded();
    const saved = page.waitForResponse((r) => r.url().includes("/privacy/consents") && r.request().method() !== "GET");
    await firstSwitch.click();
    expect((await saved).ok()).toBeTruthy();

    const badge = page.getByTestId("success-overlay-badge");
    await expect(badge).toBeVisible();
    const box = (await badge.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - viewport.width / 2), "horizontally centered").toBeLessThanOrEqual(4);
    expect(Math.abs(box.y + box.height / 2 - viewport.height / 2), "vertically centered on the screen").toBeLessThanOrEqual(4);
  });

  // GYM-124: no text touches a card or screen edge on the profile tabs.
  test("aucun texte collé à un bord sur les onglets du profil", async ({ page, user }) => {
    await openAppAs(page, user);
    await tab(page, "Profile").click();
    await expect(text(page, fr.privacy.consentsTitle)).toBeVisible();
    for (const tabLabel of [fr.profile.menuPrivacy, fr.profile.menuMeasurements, fr.profile.menuIdentity]) {
      await text(page, tabLabel).click();
      await page.waitForTimeout(1000); // cards fade in
      expect(await textsTooCloseToAnEdge(page), `texts too close to an edge on ${tabLabel}`).toEqual([]);
    }
  });
});
