import { expect, fr, openAppAs, tab, test, text } from "./support/fixtures";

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
});
