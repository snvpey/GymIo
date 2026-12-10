import { expect, fr, tab, test, text } from "./support/fixtures";

test.describe("Inscription / connexion", () => {
  // L'inscription se termine par Apple ou Google (plus d'e-mail + mot de passe) : pas testable
  // par l'UI web, ces fournisseurs ouvrent leur propre fenêtre.
  test("connexion avec le compte démo (profil dev)", async ({ page }) => {
    // Le formulaire e-mail / mot de passe n'existe pas encore dans l'UI (Apple / Google /
    // téléphone sont "bientôt disponibles"). Seul le bouton démo, présent en __DEV__ avec le
    // seed Liquibase du contexte dev, permet une connexion par l'UI aujourd'hui.
    test.skip(process.env.E2E_SKIP_DEMO_LOGIN === "1", "compte démo désactivé (E2E_SKIP_DEMO_LOGIN=1)");
    await page.goto("/");
    const loggedIn = page.waitForResponse((r) => r.url().endsWith("/auth/login") && r.request().method() === "POST");
    await text(page, fr.auth.devAdminLogin).click();
    expect((await loggedIn).status()).toBe(200);

    // Le compte démo peut ne pas avoir encore accepté les CGU sur une base neuve.
    const terms = text(page, fr.terms.acceptCheckbox);
    const home = tab(page, "Home");
    await expect(terms.or(home)).toBeVisible();
    if (await terms.isVisible()) {
      await terms.click();
      await text(page, fr.terms.continueButton).click();
    }
    await expect(home).toBeVisible();
  });
});
