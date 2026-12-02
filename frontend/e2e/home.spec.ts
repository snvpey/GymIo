import { expect, fr, openAppAs, tab, test, text } from "./support/fixtures";

test.describe("Accueil", () => {
  // GYM-132: opening the Vault used to unmount the whole app ("Rendered fewer hooks than expected").
  test("ouvrir The Vault puis revenir à l'accueil, sans erreur de rendu", async ({ page, user }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && /hooks/i.test(message.text())) errors.push(message.text());
    });

    await openAppAs(page, user);
    await text(page, fr.home.vaultSeeAll).click();
    await expect(text(page, fr.home.vaultSubtitle)).toBeVisible();

    await text(page, fr.workouts.back).click();
    await expect(text(page, fr.home.vaultSeeAll)).toBeVisible();
    await expect(tab(page, "Home")).toBeVisible();

    expect(errors, "no render error while opening and closing the Vault").toEqual([]);
  });
});
